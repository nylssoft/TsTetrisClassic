import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

let server;
let utils;
let requests;

function storage() {
    const values = new Map();
    return {
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, String(value)),
        removeItem: key => values.delete(key),
    };
}

before(async () => {
    server = await createServer({ server: { middlewareMode: true }, appType: "custom" });
    ({ utils } = await server.ssrLoadModule("/Platform.ts"));
});

beforeEach(() => {
    requests = [];
    globalThis.window = {
        sessionStorage: storage(),
        localStorage: storage(),
        location: { href: "https://example.test/tetris" },
    };
});

after(async () => {
    delete globalThis.window;
    delete globalThis.fetch;
    await server?.close();
});

function respond(handler) {
    globalThis.fetch = async (url, init) => {
        requests.push({ url, token: init?.headers?.token });
        return handler(url, init);
    };
}

test("pending authentication uses public pictures without redirecting or consuming credentials", async () => {
    for (const pending of [
        { key: "pin-required", value: "true" },
        { key: "pwdman-state", value: JSON.stringify({ token: "partial", requiresPin: true }) },
        { key: "pwdman-state", value: JSON.stringify({ token: "partial", requiresPass2: true }) },
    ]) {
        window.sessionStorage = storage();
        window.sessionStorage.setItem(pending.key, pending.value);
        window.localStorage.setItem("pwdman-lltoken", "long-lived");
        requests.length = 0;
        respond(() => Response.json({ pictures: [{ url: "/public.jpg" }] }));

        await utils.auth_lltoken();
        assert.deepEqual(await utils.fetchPictures(), [{ url: "/public.jpg" }]);
        assert.deepEqual(requests, [{ url: "/api/pwdman/slideshow", token: undefined }]);
        assert.equal(window.localStorage.getItem("pwdman-lltoken"), "long-lived");
        assert.equal(window.sessionStorage.getItem(pending.key), pending.value);
        assert.equal(window.location.href, "https://example.test/tetris");
    }
});

test("a long-lived token requiring PIN or second factor remains available for login", async () => {
    for (const requirement of ["requiresPin", "requiresPass2"]) {
        window.sessionStorage = storage();
        window.localStorage.setItem("pwdman-lltoken", "long-lived");
        requests.length = 0;
        respond(url => Response.json(url.endsWith("/lltoken")
            ? { [requirement]: true, token: "partial" }
            : { pictures: [{ url: "/public.jpg" }] }));

        await utils.auth_lltoken();
        assert.deepEqual(await utils.fetchPictures(), [{ url: "/public.jpg" }]);
        assert.deepEqual(requests.map(request => request.token), ["long-lived", undefined]);
        assert.equal(window.localStorage.getItem("pwdman-lltoken"), "long-lived");
        assert.equal(window.sessionStorage.getItem("pwdman-state"), null);
        assert.equal(window.location.href, "https://example.test/tetris");
    }
});

test("valid authentication still loads private pictures", async () => {
    window.localStorage.setItem("pwdman-lltoken", "long-lived");
    respond(url => Response.json(url.endsWith("/lltoken")
        ? { token: "access", longLivedToken: "renewed", requiresPin: false, requiresPass2: false }
        : { pictures: [{ url: "/private.jpg" }] }));

    await utils.auth_lltoken();
    assert.deepEqual(await utils.fetchPictures(), [{ url: "/private.jpg" }]);
    assert.deepEqual(requests.map(request => request.token), ["long-lived", "access"]);
    assert.equal(window.localStorage.getItem("pwdman-lltoken"), "renewed");
});

test("an expired session requiring PIN retries the slideshow anonymously", async () => {
    window.sessionStorage.setItem("pwdman-state", JSON.stringify({ token: "expired" }));
    window.localStorage.setItem("pwdman-lltoken", "long-lived");
    respond((url, init) => {
        if (url.endsWith("/lltoken")) return Response.json({ requiresPin: true });
        if (init?.headers?.token) return new Response(null, { status: 401 });
        return Response.json({ pictures: [{ url: "/public.jpg" }] });
    });

    assert.deepEqual(await utils.fetchPictures(), [{ url: "/public.jpg" }]);
    assert.deepEqual(requests.map(request => request.token), ["expired", "long-lived", undefined]);
    assert.equal(window.localStorage.getItem("pwdman-lltoken"), "long-lived");
    assert.equal(window.location.href, "https://example.test/tetris");
});
