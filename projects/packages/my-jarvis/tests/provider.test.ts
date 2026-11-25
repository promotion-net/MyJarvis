// Provider acceptance driven through the napi boundary (ported from the Rust suite):
// the null provider fails explicitly, the mock records a deterministic sequence.
import assert from "node:assert/strict";
import test from "node:test";

import {loadJarvisNative} from "../dist/native.js";

const native = loadJarvisNative();

interface SmsResult {
    ok: boolean;
    error?: string;
    receipt?: {provider: string; messageId: string};
}

function send(kind: "mock" | "null", to: string, text: string): SmsResult {
    return JSON.parse(native.providerSmsSendJson(JSON.stringify({kind, to, text}))) as SmsResult;
}

test("null provider fails explicitly", () => {
    const result = send("null", "+100", "hi");
    assert.equal(result.ok, false);
    assert.match(result.error ?? "", /sms/);
});

test("mock provider records the sequence with deterministic ids", () => {
    const a = send("mock", "+100", "first");
    const b = send("mock", "+200", "second");
    assert.deepEqual(a.receipt, {provider: "mock", messageId: "mock-000001"});
    assert.deepEqual(b.receipt, {provider: "mock", messageId: "mock-000002"});
    const messages = JSON.parse(native.providerMockSmsMessagesJson()) as Array<{to: string; text: string}>;
    assert.deepEqual(messages, [
        {to: "+100", text: "first"},
        {to: "+200", text: "second"},
    ]);
});
