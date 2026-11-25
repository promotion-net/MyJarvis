// MCP JSON-RPC acceptance driven through the napi boundary (ported from the Rust suite).
import assert from "node:assert/strict";
import test from "node:test";

import {loadJarvisNative} from "../dist/native.js";

const native = loadJarvisNative();

function handle(request: unknown): Record<string, any> | null {
    const raw = native.mcpHandleRequest(JSON.stringify(request));
    return raw === null ? null : (JSON.parse(raw) as Record<string, any>);
}

test("initialize announces the contract version", () => {
    const response = handle({jsonrpc: "2.0", id: 1, method: "initialize", params: {}});
    assert.ok(response);
    assert.equal(response.result.protocolVersion, native.mcpProtocolVersion());
    assert.equal(response.result.serverInfo.contract, "/v0");
});

test("tools/list covers the capability catalog", () => {
    const response = handle({jsonrpc: "2.0", id: 2, method: "tools/list", params: {}});
    assert.ok(response);
    const tools = response.result.tools as Array<{name: string}>;
    assert.ok(tools.some((tool) => tool.name === "db_query"));
    assert.ok(tools.some((tool) => tool.name === "sms_send"));
    assert.equal(tools.length, (JSON.parse(native.mcpToolDefinitionsJson()) as unknown[]).length);
});

test("tools/call returns the capability schema", () => {
    const response = handle({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {name: "db_query", arguments: {}},
    });
    assert.ok(response);
    const text = response.result.content[0].text as string;
    assert.ok(text.includes("db:query"));
    assert.equal(response.result.isError, false);
});

test("notifications get no response and unknown methods error", () => {
    assert.equal(handle({jsonrpc: "2.0", method: "notifications/initialized"}), null);
    const response = handle({jsonrpc: "2.0", id: 9, method: "resources/list"});
    assert.ok(response);
    assert.equal(response.error.code, -32601);
});
