import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { createServer } from "vite";

let server;
let httpServer;
let gamepad;

before(async () => {
    httpServer = createHttpServer();
    server = await createServer({ server: { middlewareMode: true, hmr: { server: httpServer } }, optimizeDeps: { noDiscovery: true }, appType: "custom" });
    gamepad = await server.ssrLoadModule("/Gamepad.ts");
});

after(async () => {
    await server?.close();
    httpServer?.close();
});

function pad(index = 0, mapping = "standard", id = "controller") {
    return {
        index, id, mapping, connected: true,
        axes: [0, 0],
        buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
    };
}

test("standard sticks, D-pad and buttons produce edge-triggered actions and release on disconnect", () => {
    const calls = [];
    const controls = new gamepad.GamepadControls((...event) => calls.push(event), new Map());
    const controller = pad();
    controller.axes[0] = -0.8;
    controller.buttons[0].pressed = true;
    controls.poll([controller], true);
    controls.poll([controller], true);
    assert.deepEqual(calls, [["left", true], ["rotate", true]]);
    controller.axes[0] = 0;
    controller.buttons[0].pressed = false;
    controller.buttons[13].pressed = true;
    controller.buttons[9].pressed = true;
    controls.poll([controller], true);
    assert.deepEqual(calls.slice(2), [["left", false], ["rotate", false], ["drop", true], ["pause", true]]);
    controls.poll([], true);
    assert.deepEqual(calls.slice(-2), [["drop", false], ["pause", false]]);
});

test("focus loss, controller replacement and remapping require a neutral controller", () => {
    const calls = [];
    const controls = new gamepad.GamepadControls((...event) => calls.push(event), new Map());
    const controller = pad();
    controller.buttons[14].pressed = true;
    controls.poll([controller], true);
    controls.poll([controller], false);
    controls.poll([controller], true);
    assert.deepEqual(calls, [["left", true], ["left", false]]);
    controller.buttons[14].pressed = false;
    controls.poll([controller], true);
    controller.buttons[14].pressed = true;
    controls.poll([controller], true);
    const replacement = pad(0, "standard", "replacement");
    replacement.buttons[15].pressed = true;
    controls.poll([replacement], true);
    assert.deepEqual(calls.slice(-2), [["left", true], ["left", false]]);
    replacement.buttons[15].pressed = false;
    controls.poll([replacement], true);
    replacement.buttons[15].pressed = true;
    controls.poll([replacement], true);
    assert.deepEqual(calls.at(-1), ["right", true]);
});

test("multiple controllers do not release an action still held by another", () => {
    const calls = [];
    const controls = new gamepad.GamepadControls((...event) => calls.push(event), new Map());
    const first = pad(0, "standard", "first");
    const second = pad(1, "standard", "second");
    first.buttons[14].pressed = true;
    second.buttons[14].pressed = true;
    controls.poll([first, second], true);
    controls.poll([second], true);
    assert.deepEqual(calls, [["left", true]]);
    second.buttons[14].pressed = false;
    controls.poll([second], true);
    assert.deepEqual(calls.at(-1), ["left", false]);
});

test("calibration requires release and repeat, permits retry, and rejects duplicate controls", () => {
    const controller = pad(0, "", "custom");
    const calibration = new gamepad.GamepadCalibration(controller);
    controller.buttons[1].pressed = true;
    assert.equal(calibration.poll(controller), "candidate");
    assert.equal(calibration.poll(controller), undefined);
    calibration.retry(controller);
    controller.buttons[1].pressed = false;
    calibration.poll(controller);
    controller.axes[0] = -0.8;
    assert.equal(calibration.poll(controller), "candidate");
    controller.axes[0] = 0;
    calibration.poll(controller);
    controller.axes[0] = -0.8;
    assert.equal(calibration.poll(controller), "confirmed");
    controller.axes[0] = 0;
    calibration.poll(controller);
    controller.axes[0] = -0.8;
    assert.equal(calibration.poll(controller), "duplicate");
    controller.axes[0] = 0;
    calibration.poll(controller);
    controller.axes[0] = 0.8;
    assert.equal(calibration.poll(controller), "candidate");
    controller.axes[0] = 0;
    calibration.poll(controller);
    controller.axes[0] = 0.8;
    assert.equal(calibration.poll(controller), "confirmed");
    controller.axes[0] = 0;
    calibration.poll(controller);
    for (const index of [0, 1]) {
        controller.buttons[index].pressed = true;
        assert.equal(calibration.poll(controller), "candidate");
        controller.buttons[index].pressed = false;
        calibration.poll(controller);
        controller.buttons[index].pressed = true;
        assert.equal(calibration.poll(controller), "confirmed");
        controller.buttons[index].pressed = false;
        calibration.poll(controller);
    }
    calibration.skip();
    assert.ok(calibration.mapping);
    assert.equal(calibration.mapping.left.type, "axis");
    assert.equal(calibration.mapping.pause, undefined);
    assert.deepEqual([...gamepad.parseGamepadMappings(JSON.stringify([["custom", calibration.mapping]]))],
        [["custom", calibration.mapping]]);
});

test("custom mappings work for nonstandard pads, validate storage, and wait for release after configuration", () => {
    const mapping = {
        left: { type: "button", index: 0 },
        right: { type: "button", index: 1 },
        rotate: { type: "button", index: 2 },
        drop: { type: "button", index: 3 },
    };
    const controller = pad(0, "", "custom");
    const calls = [];
    const controls = new gamepad.GamepadControls((...event) => calls.push(event), new Map());
    controller.buttons[2].pressed = true;
    controls.poll([controller], true);
    assert.deepEqual(calls, []);
    controls.setMapping("custom", mapping);
    controls.poll([controller], true);
    assert.deepEqual(calls, []);
    controller.buttons[2].pressed = false;
    controls.poll([controller], true);
    controller.buttons[2].pressed = true;
    controls.poll([controller], true);
    assert.deepEqual(calls, [["rotate", true]]);
    assert.throws(() => gamepad.parseGamepadMappings(JSON.stringify([["custom", { ...mapping, drop: mapping.rotate }]])));
    assert.throws(() => gamepad.parseGamepadMappings('{"invalid":true}'));
});

test("gamepad reading retries after errors without repeatedly logging the same failure", () => {
    let available = false;
    const errors = [];
    const reader = new gamepad.GamepadReader(() => {
        if (!available) throw new Error("unavailable");
        return [pad()];
    }, error => errors.push(error.message));
    reader.poll();
    reader.poll();
    assert.deepEqual(errors, ["unavailable"]);
    available = true;
    assert.equal(reader.poll().length, 1);
    available = false;
    reader.poll();
    assert.deepEqual(errors, ["unavailable", "unavailable"]);
});
