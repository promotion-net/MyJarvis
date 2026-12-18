//! Frameless window glue for the Windows WAE host.
//!
//! WAE creates the window with `WS_THICKFRAME`, so the client area is inset by
//! the native sizing frame — the light strip above the drawn title bar. WebView2
//! also renders into a child HWND, so the host's `WM_NCHITTEST` drag regions
//! never receive the pointer. The shell therefore removes the frame here and
//! hands real caption gestures to Windows. Resize handles and synthetic harness
//! movements use screen coordinates supplied by the page.

#[cfg(windows)]
mod imp {
    use std::mem::size_of;
    use std::sync::atomic::{AtomicBool, AtomicIsize, Ordering};
    use std::sync::Mutex;

    use windows::Win32::Foundation::{POINT, HWND, LPARAM, LRESULT, RECT, WPARAM};
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWM_WINDOW_CORNER_PREFERENCE, DWMWA_WINDOW_CORNER_PREFERENCE,
        DWMWCP_ROUND,
    };
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::System::Threading::GetCurrentThreadId;
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, ReleaseCapture, VK_LBUTTON};
    use windows::Win32::UI::WindowsAndMessaging::{GetCursorPos, HTCAPTION, WM_NCLBUTTONDOWN};
    use windows::Win32::UI::WindowsAndMessaging::{
        CallWindowProcW, DefWindowProcW, EnumThreadWindows, GetClassNameW, GetClientRect,
        GetWindowLongPtrW, GetWindowRect, IsZoomed, PostMessageW, SendMessageW, SetWindowLongPtrW,
        SetWindowPos, ShowWindow, GWLP_WNDPROC, NCCALCSIZE_PARAMS, SET_WINDOW_POS_FLAGS,
        SIZE_RESTORED, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER,
        SW_MAXIMIZE, SW_MINIMIZE, SW_RESTORE, WM_APP, WM_NCCALCSIZE, WM_SIZE, WNDPROC,
    };

    use crate::ResizeEdge;

    const HOST_CLASS: &str = "WAE_WEBVIEW_HOST";
    const MIN_TRACK_WIDTH: i32 = 640;
    const MIN_TRACK_HEIGHT: i32 = 480;

    static ROOT: AtomicIsize = AtomicIsize::new(0);
    static PREVIOUS_PROC: AtomicIsize = AtomicIsize::new(0);

    /// Coalesced move/size target: the pointer only ever needs the newest
    /// position, so the IPC thread posts once and the window thread applies the
    /// latest rect — a slow frame never builds a backlog of stale moves.
    #[derive(Clone, Copy)]
    struct Target {
        x: i32,
        y: i32,
        width: i32,
        height: i32,
        flags: u32,
    }

    const WM_APP_TRACK: u32 = WM_APP + 1;
    const WM_APP_CAPTION: u32 = WM_APP + 23;

    // Transfer the gesture to the owning thread. Windows manages capture,
    // snap targets, DPI transitions and restoring a maximized window.
    pub fn native_drag() -> Result<(), String> {
        unsafe { PostMessageW(Some(root()?), WM_APP_CAPTION, WPARAM(0), LPARAM(0)) }
            .map_err(|error| error.to_string())
    }

    static PENDING: Mutex<Option<Target>> = Mutex::new(None);
    static QUEUED: AtomicBool = AtomicBool::new(false);

    #[derive(Clone, Copy)]
    enum Track {
        Move,
        Resize(ResizeEdge),
    }

    /// Gesture anchor: page screen coordinates (CSS px) plus the window rect at
    /// the moment the pointer went down.
    #[derive(Clone, Copy)]
    struct TrackState {
        mode: Track,
        origin: (f64, f64),
        rect: RECT,
        scale: f64,
        applied: (i32, i32),
    }

    static TRACKING: Mutex<Option<TrackState>> = Mutex::new(None);

    /// Strip the native frame from the host window and wire the move/size helpers.
    pub fn install() {
        let Some(hwnd) = find_host_window()
        else {
            eprintln!("desktop shell: frameless: WAE host window not found");
            return;
        };
        unsafe {
            ROOT.store(hwnd.0 as isize, Ordering::SeqCst);
            let previous = GetWindowLongPtrW(hwnd, GWLP_WNDPROC);
            if previous == 0 {
                eprintln!("desktop shell: frameless: host window procedure unavailable");
                return;
            }
            PREVIOUS_PROC.store(previous, Ordering::SeqCst);
            SetWindowLongPtrW(hwnd, GWLP_WNDPROC, frameless_proc as *const () as usize as isize);
            // Windows 11 rounds top-level window corners at the compositor; the
            // drawn surface has no native frame, so ask DWM for the rounding.
            let preference = DWMWCP_ROUND;
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                &preference as *const _ as *const core::ffi::c_void,
                size_of::<DWM_WINDOW_CORNER_PREFERENCE>() as u32,
            );
            // Re-run the non-client calculation, then nudge WAE so the WebView is
            // resized to the now frame-less client area.
            let _ = SetWindowPos(
                hwnd,
                None,
                0,
                0,
                0,
                0,
                SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER,
            );
            let mut client = RECT::default();
            if GetClientRect(hwnd, &mut client).is_ok() {
                let width = (client.right - client.left).max(0) as u32;
                let height = (client.bottom - client.top).max(0) as u32;
                let packed = (((height & 0xFFFF) << 16) | (width & 0xFFFF)) as isize;
                SendMessageW(hwnd, WM_SIZE, Some(WPARAM(SIZE_RESTORED as usize)), Some(LPARAM(packed)));
            }
        }
    }

    /// Caption buttons are applied straight on the host window: the harness
    /// session serves the control socket itself, so nothing would drain a queue.
    pub fn minimize() -> Result<(), String> {
        let hwnd = root()?;
        unsafe {
            let _ = ShowWindow(hwnd, SW_MINIMIZE);
        }
        Ok(())
    }

    pub fn toggle_maximize() -> Result<(), String> {
        let hwnd = root()?;
        unsafe {
            let next = if IsZoomed(hwnd).as_bool() { SW_RESTORE } else { SW_MAXIMIZE };
            let _ = ShowWindow(hwnd, next);
        }
        Ok(())
    }

    pub fn is_maximized() -> bool {
        root().is_ok_and(|hwnd| unsafe { IsZoomed(hwnd).as_bool() })
    }

    /// Title bar pressed: anchor the gesture at the page's screen coordinates.
    pub fn begin_drag(x: f64, y: f64, scale: f64) -> Result<(), String> {
        begin(Track::Move, x, y, scale)
    }

    /// Resize handle pressed: anchor the gesture on the grabbed edge.
    pub fn begin_resize(edge: ResizeEdge, x: f64, y: f64, scale: f64) -> Result<(), String> {
        begin(Track::Resize(edge), x, y, scale)
    }

    fn begin(mode: Track, x: f64, y: f64, scale: f64) -> Result<(), String> {
        let hwnd = root()?;
        // A stale wake-up from the previous gesture must not move the window
        // after a new anchor was taken.
        if let Ok(mut pending) = PENDING.lock() {
            *pending = None;
        }
        unsafe {
            if IsZoomed(hwnd).as_bool() {
                let _ = ShowWindow(hwnd, SW_RESTORE);
            }
            let mut rect = RECT::default();
            GetWindowRect(hwnd, &mut rect).map_err(|error| format!("window rect unavailable: {error}"))?;
            let scale = if scale.is_finite() && scale > 0.0 { scale.clamp(0.5, 4.0) } else { 1.0 };
            *TRACKING.lock().map_err(|_| "window tracking state poisoned".to_owned())? =
                Some(TrackState { mode, origin: (x, y), rect, scale, applied: (0, 0) });
        }
        Ok(())
    }

    /// Pointer moved: publish the newest target rect and let the window thread
    /// apply it. Intermediate positions are dropped on purpose.
    pub fn track_to(x: f64, y: f64) {
        let Ok(mut slot) = TRACKING.lock()
        else {
            return;
        };
        let Some(mut state) = *slot
        else {
            return;
        };
        if !x.is_finite() || !y.is_finite() {
            return;
        }
        let dx = ((x - state.origin.0) * state.scale).round() as i32;
        let dy = ((y - state.origin.1) * state.scale).round() as i32;
        if (dx, dy) == state.applied {
            return;
        }
        state.applied = (dx, dy);
        *slot = Some(state);
        let raw = ROOT.load(Ordering::SeqCst);
        if raw == 0 {
            *slot = None;
            return;
        }
        let hwnd = HWND(raw as *mut core::ffi::c_void);
        let rect = state.rect;
        let target = match state.mode {
            Track::Move => Target {
                x: rect.left + dx,
                y: rect.top + dy,
                width: 0,
                height: 0,
                flags: (SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE).0,
            },
            Track::Resize(edge) => {
                let (mut left, mut top, mut right, mut bottom) =
                    (rect.left, rect.top, rect.right, rect.bottom);
                if matches!(edge, ResizeEdge::Left | ResizeEdge::TopLeft | ResizeEdge::BottomLeft) {
                    left += dx;
                }
                if matches!(edge, ResizeEdge::Right | ResizeEdge::TopRight | ResizeEdge::BottomRight) {
                    right += dx;
                }
                if matches!(edge, ResizeEdge::Top | ResizeEdge::TopLeft | ResizeEdge::TopRight) {
                    top += dy;
                }
                if matches!(edge, ResizeEdge::Bottom | ResizeEdge::BottomLeft | ResizeEdge::BottomRight) {
                    bottom += dy;
                }
                if right - left < MIN_TRACK_WIDTH {
                    if matches!(edge, ResizeEdge::Left | ResizeEdge::TopLeft | ResizeEdge::BottomLeft) {
                        left = right - MIN_TRACK_WIDTH;
                    }
                    else {
                        right = left + MIN_TRACK_WIDTH;
                    }
                }
                if bottom - top < MIN_TRACK_HEIGHT {
                    if matches!(edge, ResizeEdge::Top | ResizeEdge::TopLeft | ResizeEdge::TopRight) {
                        top = bottom - MIN_TRACK_HEIGHT;
                    }
                    else {
                        bottom = top + MIN_TRACK_HEIGHT;
                    }
                }
                Target {
                    x: left,
                    y: top,
                    width: right - left,
                    height: bottom - top,
                    flags: (SWP_NOZORDER | SWP_NOACTIVATE).0,
                }
            }
        };
        if let Ok(mut pending) = PENDING.lock() {
            *pending = Some(target);
        }
        // One posted wake-up per frame at most: the window thread reads the
        // newest target when it gets there.
        if !QUEUED.swap(true, Ordering::SeqCst) {
            unsafe {
                let _ = PostMessageW(Some(hwnd), WM_APP_TRACK, WPARAM(0), LPARAM(0));
            }
        }
    }

    /// Apply the newest published target on the window thread.
    fn apply_pending(hwnd: HWND) {
        let target = PENDING.lock().ok().and_then(|mut slot| slot.take());
        let Some(target) = target
        else {
            return;
        };
        unsafe {
            let _ = SetWindowPos(
                hwnd,
                None,
                target.x,
                target.y,
                target.width,
                target.height,
                SET_WINDOW_POS_FLAGS(target.flags),
            );
        }
    }

    /// Pointer released: forget the gesture.
    pub fn end_track() {
        if let Ok(mut slot) = TRACKING.lock() {
            *slot = None;
        }
    }

    fn root() -> Result<HWND, String> {
        let raw = ROOT.load(Ordering::SeqCst);
        if raw == 0 {
            return Err("frameless window is not installed".to_owned());
        }
        Ok(HWND(raw as *mut core::ffi::c_void))
    }

    fn find_host_window() -> Option<HWND> {
        unsafe extern "system" fn visit(hwnd: HWND, lparam: LPARAM) -> windows::core::BOOL {
            let mut buffer = [0u16; 96];
            let length = unsafe { GetClassNameW(hwnd, &mut buffer) };
            if length > 0 && String::from_utf16_lossy(&buffer[..length as usize]) == HOST_CLASS {
                let slot = unsafe { &mut *(lparam.0 as *mut Option<HWND>) };
                *slot = Some(hwnd);
                return false.into();
            }
            true.into()
        }

        let mut found: Option<HWND> = None;
        unsafe {
            let _ = EnumThreadWindows(
                GetCurrentThreadId(),
                Some(visit),
                LPARAM(&mut found as *mut Option<HWND> as isize),
            );
        }
        found
    }

    unsafe extern "system" fn frameless_proc(
        hwnd: HWND,
        message: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if message == WM_APP_CAPTION {
            unsafe {
                let mut point = POINT::default();
                if GetAsyncKeyState(VK_LBUTTON.0 as i32) < 0 && GetCursorPos(&mut point).is_ok() {
                    let _ = ReleaseCapture();
                    let xy = (point.x & 0xffff) | ((point.y & 0xffff) << 16);
                    return DefWindowProcW(hwnd, WM_NCLBUTTONDOWN, WPARAM(HTCAPTION as usize), LPARAM(xy as isize));
                }
            }
            return LRESULT(0);
        }
        if message == WM_APP_TRACK {
            QUEUED.store(false, Ordering::SeqCst);
            apply_pending(hwnd);
            return LRESULT(0);
        }
        if message == WM_NCCALCSIZE && wparam.0 != 0 {
            // Maximized windows are inflated by the resize frame; clamp the client
            // to the monitor work area so the surface never spills off-screen.
            unsafe {
                if IsZoomed(hwnd).as_bool() {
                    let params = &mut *(lparam.0 as *mut NCCALCSIZE_PARAMS);
                    let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
                    let mut info =
                        MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
                    if GetMonitorInfoW(monitor, &mut info).as_bool() {
                        params.rgrc[0] = info.rcWork;
                    }
                }
            }
            return LRESULT(0);
        }
        let previous = PREVIOUS_PROC.load(Ordering::SeqCst);
        if previous == 0 {
            return unsafe { DefWindowProcW(hwnd, message, wparam, lparam) };
        }
        let procedure: WNDPROC = unsafe { std::mem::transmute(previous) };
        match procedure {
            Some(procedure) => unsafe { CallWindowProcW(Some(procedure), hwnd, message, wparam, lparam) },
            None => unsafe { DefWindowProcW(hwnd, message, wparam, lparam) },
        }
    }
}

#[cfg(not(windows))]
mod imp {
    use crate::ResizeEdge;

    pub fn install() {}

    pub fn is_maximized() -> bool { false }

    pub fn native_drag() -> Result<(), String> {
        Err("Native caption dragging is unavailable".to_owned())
    }

    pub fn end_track() {}

    pub fn minimize() -> Result<(), String> {
        Err("frameless window helpers are only implemented on Windows".to_owned())
    }

    pub fn toggle_maximize() -> Result<(), String> {
        Err("frameless window helpers are only implemented on Windows".to_owned())
    }

    pub fn track_to(_x: f64, _y: f64) {}

    pub fn begin_drag(_x: f64, _y: f64, _scale: f64) -> Result<(), String> {
        Err("frameless window helpers are only implemented on Windows".to_owned())
    }

    pub fn begin_resize(_edge: ResizeEdge, _x: f64, _y: f64, _scale: f64) -> Result<(), String> {
        Err("frameless window helpers are only implemented on Windows".to_owned())
    }
}

pub use imp::{begin_drag, begin_resize, end_track, install, is_maximized, minimize, native_drag, toggle_maximize, track_to};
