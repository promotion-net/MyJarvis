// Contract acceptance: the napi boundary emits camelCase keys and stays in lockstep
// with the `@my-jarvis/types` catalog (the core itself remains snake_case).
import assert from "node:assert/strict";
import test from "node:test";

import {CAPABILITIES, CONTRACT_VERSION} from "@my-jarvis/types";

import {loadJarvisNative} from "../dist/native.js";

const native = loadJarvisNative();

/** Key-sorted JSON: serde emits alphabetical object keys, the TS literal keeps authoring order. */
function canonical(value: unknown): string {
    return JSON.stringify(value, (_key, item) =>
        item && typeof item === "object" && !Array.isArray(item)
            ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, (item as Record<string, unknown>)[key]]))
            : item);
}

test("contract version matches the types package", () => {
    assert.equal(native.contractVersion(), CONTRACT_VERSION);
});

test("capability catalog equals the types contract (camelCase boundary)", () => {
    const catalog = JSON.parse(native.capabilityCatalogJson()) as Array<Record<string, unknown>>;
    assert.equal(canonical(catalog), canonical(CAPABILITIES));
    for (const entry of catalog) {
        assert.ok("inputSchema" in entry, `entry ${entry.id} must expose camelCase inputSchema`);
        assert.ok(!("input_schema" in entry), `entry ${entry.id} must not leak snake_case keys`);
    }
});

test("mcp tool definitions mirror the catalog", () => {
    const tools = JSON.parse(native.mcpToolDefinitionsJson()) as Array<{name: string; inputSchema: unknown}>;
    // The MCP surface adds the `mj_capabilities` meta-tool on top of the capability tools.
    assert.equal(tools.length, CAPABILITIES.length + 1);
    assert.ok(tools.some((tool) => tool.name === "mj_capabilities"));
    for (const tool of tools) {
        assert.ok("inputSchema" in tool, `tool ${tool.name} uses the MCP camelCase wire key`);
    }
});

test("sandbox host registry is a non-empty jarvis:* whitelist", () => {
    const registry = JSON.parse(native.sandboxHostRegistryJson()) as {modules: Array<{specifier: string}>};
    assert.ok(registry.modules.length > 0);
    assert.ok(registry.modules.every((module) => module.specifier === "jarvis" || module.specifier.startsWith("jarvis:")));
});
