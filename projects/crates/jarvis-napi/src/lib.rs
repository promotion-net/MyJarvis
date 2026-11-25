//! napi-rs bindings: the orthogonal export surface of the open interface
//! capabilities (the only native egress).
//!
//! Grouped by domain: `core` (contract version and capability catalog), `mcp`
//! (protocol version, tool definitions and the pure JSON-RPC handler),
//! `sandbox` (host module registry and the standalone mock-dispatch runner),
//! `provider` (deterministic null/mock SMS behaviour). The CLI ships no native
//! binary — the `my-jarvis` npm package assembles these exports with
//! `@vmz/commander`. Metering writes are out of scope: they belong to the host
//! runtime and its billing layer.
//!
//! Naming boundary: the Rust core is snake_case (language-neutral truth source,
//! ready for a future PyO3 binding). camelCase renames happen **only here**, at
//! the Node-API edge — napi-derive camelCases function names and the boundary
//! structs below camelCase payload keys.

use std::sync::OnceLock;
use std::time::Duration;

use napi::bindgen_prelude::Error;
use napi_derive::napi;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

fn to_json<T: Serialize>(value: &T) -> Result<String, Error> {
    serde_json::to_string(value).map_err(|err| Error::from_reason(err.to_string()))
}

fn from_json<'de, T: Deserialize<'de>>(raw: &'de str) -> Result<T, Error> {
    serde_json::from_str(raw).map_err(|err| Error::from_reason(err.to_string()))
}

// ---- core ----

/// Boundary shape of one catalog entry: snake_case in the core, camelCase for JS.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CapabilityJs {
    id: String,
    summary: String,
    input_schema: serde_json::Value,
    metered: bool,
}

#[napi]
pub fn contract_version() -> String {
    jarvis_core::CONTRACT_VERSION.to_string()
}

/// Capability catalog JSON (the data behind `mj capabilities`).
#[napi]
pub fn capability_catalog_json() -> Result<String, Error> {
    let entries: Vec<CapabilityJs> = jarvis_core::capability_catalog()
        .iter()
        .map(|entry| CapabilityJs {
            id: entry.id.clone(),
            summary: entry.summary.clone(),
            input_schema: entry.input_schema.clone(),
            metered: entry.metered,
        })
        .collect();
    to_json(&entries)
}

// ---- mcp ----

#[napi]
pub fn mcp_protocol_version() -> String {
    jarvis_mcp::PROTOCOL_VERSION.to_string()
}

/// MCP `tools/list` definitions JSON (the data behind `mj schema --mcp`).
#[napi]
pub fn mcp_tool_definitions_json() -> Result<String, Error> {
    to_json(&jarvis_mcp::tool_definitions())
}

/// Handles one JSON-RPC request string; notifications (no response required) return null.
#[napi]
pub fn mcp_handle_request(request_json: String) -> Result<Option<String>, Error> {
    let request: serde_json::Value =
        serde_json::from_str(&request_json).map_err(|err| Error::from_reason(err.to_string()))?;
    jarvis_mcp::handle_request(&request).map(|response| to_json(&response)).transpose()
}

// ---- sandbox ----

/// Host module registry JSON (the `jarvis:*` whitelist, same source as the sandbox loader).
#[napi]
pub fn sandbox_host_registry_json() -> Result<String, Error> {
    to_json(&jarvis_sandbox::default_host_registry())
}

/// Standalone sandbox request (camelCase at this boundary): `code` runs against a
/// built-in mock dispatcher (`mj.echo.pong` / `mj.boom.fail`), with an optional
/// `hostRegistry` override and `timeoutMs`.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SandboxRunJs {
    code: String,
    #[serde(default = "default_app_id")]
    app_id: String,
    #[serde(default)]
    host_registry: Option<Value>,
    #[serde(default)]
    timeout_ms: Option<u64>,
}

fn default_app_id() -> String {
    "solo".into()
}

/// Mock dispatcher mirroring the standalone acceptance: deterministic echo/boom replies.
struct MockDispatcher;

#[async_trait::async_trait]
impl jarvis_sandbox::Dispatcher for MockDispatcher {
    async fn dispatch(&self, app_id: &str, method: &str, params: Value) -> Result<Value, String> {
        match method {
            "mj.echo.pong" => Ok(json!({ "app": app_id, "params": params, "pong": true })),
            "mj.boom.fail" => Err("boom".into()),
            other => Err(format!("unknown method {other}")),
        }
    }
}

/// Runs one sandbox script with the mock dispatcher; resolves to
/// `{ ok: true }` or `{ ok: false, kind, message }` (`kind`: `timeout` / `failed` / `spawn`).
#[napi]
pub fn sandbox_run_json(request_json: String) -> Result<String, Error> {
    let request: SandboxRunJs = from_json(&request_json)?;
    let mut opts = jarvis_sandbox::SandboxOptions::new(request.app_id);
    opts.host_registry = request.host_registry;
    if let Some(ms) = request.timeout_ms {
        opts.timeout = Duration::from_millis(ms);
    }
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|err| Error::from_reason(err.to_string()))?;
    let outcome = runtime.block_on(jarvis_sandbox::run(request.code.as_str(), std::sync::Arc::new(MockDispatcher), opts));
    let payload = match outcome {
        Ok(()) => json!({ "ok": true }),
        Err(jarvis_sandbox::SandboxError::Timeout(_)) => json!({ "ok": false, "kind": "timeout", "message": "sandbox timed out" }),
        Err(jarvis_sandbox::SandboxError::Failed { status, stderr }) => json!({ "ok": false, "kind": "failed", "message": status, "stderr": stderr }),
        Err(err) => json!({ "ok": false, "kind": "spawn", "message": err.to_string() }),
    };
    to_json(&payload)
}

// ---- provider ----

/// Shared deterministic mock provider: the call sequence persists for the
/// process lifetime, mirroring the Rust acceptance contract.
fn mock_sms() -> &'static jarvis_provider::mock::MockSmsProvider {
    static MOCK: OnceLock<jarvis_provider::mock::MockSmsProvider> = OnceLock::new();
    MOCK.get_or_init(jarvis_provider::mock::MockSmsProvider::new)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SmsSendJs {
    kind: String,
    to: String,
    text: String,
}

/// Boundary shape of one receipt: `message_id` in the core, `messageId` for JS.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SmsReceiptJs {
    provider: String,
    message_id: String,
}

/// Sends one SMS through the selected provider (`kind`: `mock` or `null`);
/// resolves to `{ ok: true, receipt }` or `{ ok: false, error }`.
#[napi]
pub fn provider_sms_send_json(request_json: String) -> Result<String, Error> {
    let request: SmsSendJs = from_json(&request_json)?;
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|err| Error::from_reason(err.to_string()))?;
    use jarvis_provider::sms::SmsProvider;
    let outcome = match request.kind.as_str() {
        "mock" => runtime.block_on(mock_sms().send(&request.to, &request.text)),
        "null" => runtime.block_on(jarvis_provider::sms::NullSmsProvider.send(&request.to, &request.text)),
        other => return Err(Error::from_reason(format!("unknown provider kind {other}"))),
    };
    let payload = match outcome {
        Ok(receipt) => json!({
            "ok": true,
            "receipt": SmsReceiptJs { provider: receipt.provider, message_id: receipt.message_id },
        }),
        Err(err) => json!({ "ok": false, "error": err.to_string() }),
    };
    to_json(&payload)
}

/// Recorded `(to, text)` pairs of the mock provider in call order.
#[napi]
pub fn provider_mock_sms_messages_json() -> Result<String, Error> {
    let pairs: Vec<Value> = mock_sms()
        .messages()
        .into_iter()
        .map(|(to, text)| json!({ "to": to, "text": text }))
        .collect();
    to_json(&pairs)
}
