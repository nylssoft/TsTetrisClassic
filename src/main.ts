import { tetris } from "./Game";
import { controls } from "./Controls";
import { utils } from "./Platform";

async function start(): Promise<void> {
    try {
        await utils.set_locale();
        tetris.init();
    } catch (error) {
        console.error("Tetris Classic initialization failed:", error);
        const message = controls.create(document.body, "p", "alert alert-danger m-3", `Tetris Classic could not start: ${String(error)}`);
        message.setAttribute("role", "alert");
    }
}

void start();
