/**
 * wae 安装包配置：`wae installer` 读取本段生成可安装、可覆盖升级的 MSI。
 *
 * 约束：
 * - `product.upgradeCode` 一经发布不可变更（MSI Upgrade 表的身份）。
 * - `payload[].source` 相对本文件；目录会递归安装到 `directory` 指定的子目录。
 * - 默认 `scope: 'per-user'`：安装到 `%LOCALAPPDATA%\MYJARVIS`，无需提权。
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
