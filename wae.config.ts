/**
 * wae installer config: `wae installer` reads this block to produce an
 * installable, upgrade-overwriting MSI.
 *
 * Constraints:
 * - `product.upgradeCode` is immutable once published (MSI Upgrade table identity).
 * - `payload[].source` is relative to this file; directories install recursively into `directory`.
 * - Default `scope: 'per-user'`: installs to `%LOCALAPPDATA%\MYJARVIS`, no elevation.
 */
export default {
    installer: {
        product: {
            name: 'MyJarvis',
            version: '0.1.0',
            manufacturer: 'VMZ',
            language: 1033,
            upgradeCode: 'F418A17E-3C01-46E2-805E-A22520213A2A',
            icon: 'dist/MyJarvis/MyJarvis.ico',
        },
        payload: [
            { source: 'dist/MyJarvis/MyJarvis.exe' },
            { source: 'dist/MyJarvis/MyJarvis.ico' },
            { source: 'dist/MyJarvis/ui', directory: 'ui' },
        ],
        output: 'dist/installer/MyJarvis-0.1.0.msi',
        scope: 'per-user',
        majorUpgrade: true,
    },
};
