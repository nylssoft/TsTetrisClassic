import { tetris } from "./Game";
import { controls } from "./Controls";
import { utils } from "./Platform";

async function start(): Promise<void> {
    try {
        await utils.set_locale();
        await utils.auth_lltoken();
        const pictures = await utils.fetchPictures();
        tetris.init(pictures);
    } catch (error) {
        console.error("Tetris Classic initialization failed:", error);
        const message = controls.create(document.body, "p", undefined, `Tetris Classic could not start: ${String(error)}`);
        message.setAttribute("role", "alert");
    }
}

void start();
