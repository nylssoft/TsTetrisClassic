import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

let server;
let rules;
let help;
let platform;

before(async () => {
    server = await createServer({ server: { middlewareMode: true }, appType: "custom" });
    rules = await server.ssrLoadModule("/Game.ts");
    help = await server.ssrLoadModule("/Help.ts");
    platform = await server.ssrLoadModule("/Platform.ts");
});

after(async () => {
    await server?.close();
});

test("Classic spawning rejects an occupied top row and movement respects settled blocks", () => {
    const { Playground, OBlock, ColorEnums } = rules;
    const occupied = new Playground(10, 20);
    occupied.setColor(0, 0, ColorEnums.BLUE);
    assert.equal(new OBlock().placeFirstRow(occupied), false);

    const playground = new Playground(10, 20);
    const block = new OBlock();
    assert.equal(block.placeFirstRow(playground), true);
    playground.setColor(6, 0, ColorEnums.BLUE);
    assert.equal(block.moveRight(playground), false);
    assert.equal(block.x, 4);
    assert.equal(block.moveDown(playground), true);
    block.stop(playground);
    assert.equal(playground.getColor(4, 1), ColorEnums.YELLOW);
    assert.equal(playground.getColor(5, 2), ColorEnums.YELLOW);
});

test("Classic I-piece rotation kicks away from walls but cannot rotate through occupied cells", () => {
    const { Playground, IBlock, ColorEnums } = rules;
    const playground = new Playground(10, 20);
    const block = new IBlock();
    assert.equal(block.move(playground, 0, 5, 0), true);
    assert.equal(block.rotateRight(playground), true);
    assert.equal(block.x, 2);
    assert.equal(block.orientation, 1);
    assert.deepEqual(block.getRelativePoints(1), [[0, 2], [-1, 2], [-2, 2], [1, 2]]);

    const blocked = new IBlock();
    assert.equal(blocked.move(playground, 9, 5, 0), true);
    playground.setColor(6, 7, ColorEnums.RED);
    assert.equal(blocked.rotateRight(playground), false);
    assert.equal(blocked.x, 9);
    assert.equal(blocked.orientation, 0);
});

test("Classic line clearing empties full rows and drops them one animation step at a time", () => {
    const { Playground, ColorEnums } = rules;
    const playground = new Playground(10, 20);
    playground.setColor(2, 17, ColorEnums.GREEN);
    for (let x = 0; x < 10; x++) {
        playground.setColor(x, 18, ColorEnums.BLUE);
        playground.setColor(x, 19, ColorEnums.BLUE);
    }
    assert.equal(playground.clearFullRows(), 2);
    assert.equal(playground.getColor(0, 18), ColorEnums.EMPTY);
    assert.equal(playground.hasDropRows(), true);
    assert.equal(playground.dropOneRow(), true);
    assert.equal(playground.getColor(2, 18), ColorEnums.GREEN);
    assert.equal(playground.hasDropRows(), true);
    assert.equal(playground.dropOneRow(), true);
    assert.equal(playground.getColor(2, 19), ColorEnums.GREEN);
    assert.equal(playground.hasDropRows(), false);
    assert.equal(playground.dropOneRow(), false);
});

test("help follows German locale variants and falls back to English", () => {
    assert.match(help.getHelpText("de-DE"), /Spielziel und Punkte/);
    assert.match(help.getHelpText("DE-at"), /Touchsteuerung/);
    assert.match(help.getHelpText("en-US"), /Goal and scoring/);
    assert.equal(help.getHelpText("fr-FR"), help.getHelpText("en-US"));
});

test("portal display language takes precedence and sets the document language", async () => {
    const saved = new Map(["window", "document", "navigator", "fetch"].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    const storage = values => ({
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
    });
    const session = new Map([["portal-display-locale", "de-DE"], ["locale", "fr"]]);
    const local = new Map([["locale", "en"]]);
    const urls = [];
    try {
        Object.defineProperty(globalThis, "window", { configurable: true, value: {
            sessionStorage: storage(session),
            localStorage: storage(local),
            location: { origin: "http://localhost" },
        } });
        Object.defineProperty(globalThis, "document", { configurable: true, value: { documentElement: { lang: "" } } });
        Object.defineProperty(globalThis, "navigator", { configurable: true, value: { language: "es" } });
        Object.defineProperty(globalThis, "fetch", { configurable: true, value: async url => {
            urls.push(url);
            return { ok: true, json: async () => urls.length === 1 ? "/locale/de.json" : { HELLO: "Hallo" } };
        } });
        await platform.utils.set_locale();
        assert.equal(platform.utils.get_locale(), "de-DE");
        assert.equal(urls[0], "/api/pwdman/locale/url/de-DE");
        assert.equal(document.documentElement.lang, "de-DE");
        assert.equal(platform._T("HELLO"), "Hallo");
        assert.equal(local.get("locale"), "de-DE");
        assert.equal(session.get("locale"), "de-DE");
    } finally {
        for (const [key, descriptor] of saved) {
            if (descriptor) Object.defineProperty(globalThis, key, descriptor);
            else delete globalThis[key];
        }
    }
});
