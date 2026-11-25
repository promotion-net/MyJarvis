// Standalone sandbox acceptance driven through the napi boundary (ported from
// the Rust suite): mock-dispatch round trips, error propagation, aggregate and
// global injection, whitelist rejection and timeout kill.
import assert from "node:assert/strict";
import test from "node:test";

import {loadJarvisNative} from "../dist/native.js";

const native = loadJarvisNative();

const hostRegistry = {
    modules: [
        {
            specifier: "jarvis:echo",
            kind: "domain",
            exports: [
                {name: "pong", method: "mj.echo.pong"},
                {name: "fail", method: "mj.boom.fail"},
            ],
        },
        {specifier: "jarvis", kind: "aggregate", exports: []},
        {specifier: "jarvis:global", kind: "global", exports: []},
    ],
};

interface SandboxResult {
    ok: boolean;
    kind?: string;
    message?: string;
    stderr?: string;
}

function run(code: string, timeoutMs?: number): SandboxResult {
    const payload = JSON.stringify(timeoutMs === undefined ? {code, appId: "solo", hostRegistry} : {code, appId: "solo", hostRegistry, timeoutMs});
    return JSON.parse(native.sandboxRunJson(payload)) as SandboxResult;
}

test("domain module round trip", () => {
    const result = run(`
        import { pong } from "jarvis:echo";
        const r = await pong({ n: 1 });
        if (!r.pong || r.app !== "solo" || r.params.n !== 1) {
            throw new Error("bad response: " + JSON.stringify(r));
        }
    `);
    assert.deepEqual(result, {ok: true});
});

test("dispatcher errors reject the call promise", () => {
    const result = run(`
        import { fail } from "jarvis:echo";
        let caught = null;
        try {
            await fail({});
        } catch (err) {
            caught = String(err.message);
        }
        if (!caught || !caught.includes("boom")) {
            throw new Error("expected rejection containing boom, got: " + caught);
        }
    `);
    assert.deepEqual(result, {ok: true});
});

test("aggregate mj is a frozen view of the registry", () => {
    const result = run(`
        import { mj } from "jarvis";
        const r = await mj.echo.pong({ via: "aggregate" });
        if (!r.pong) throw new Error("aggregate call failed");
        let rejected = false;
        try {
            mj.echo.hacked = () => {};
        } catch {
            rejected = true;
        }
        if (!rejected) throw new Error("aggregate mj must be frozen");
        if (mj.notinregistry !== undefined) throw new Error("aggregate must match registry");
    `);
    assert.deepEqual(result, {ok: true});
});

test("global injection is explicit and frozen", () => {
    const result = run(`
        if (typeof globalThis.mj !== "undefined") {
            throw new Error("global mj must not be injected by default");
        }
        await import("jarvis:global");
        const r = await mj.echo.pong({ via: "global" });
        if (!r.pong) throw new Error("global call failed");
        let rejected = false;
        try {
            globalThis.mj = 1;
        } catch {
            rejected = true;
        }
        if (!rejected) throw new Error("injected global mj must be non-writable");
    `);
    assert.deepEqual(result, {ok: true});
});

test("unregistered specifiers are rejected", () => {
    for (const source of ['import "jarvis:bogus";', 'import "node:fs";', 'import "fs";', 'import "some-npm-package";']) {
        const result = run(source);
        assert.equal(result.ok, false, `expected rejection for ${source}`);
        assert.equal(result.kind, "failed");
        assert.ok(result.stderr?.includes("ERR_UNKNOWN_HOST_MODULE"), `stderr: ${result.stderr}`);
    }
});

test("timeout kills the sidecar", () => {
    const result = run("await new Promise(() => {});", 500);
    assert.equal(result.ok, false);
    assert.equal(result.kind, "timeout");
});
