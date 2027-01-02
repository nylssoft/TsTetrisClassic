import "bootstrap/dist/css/bootstrap.min.css";
import "./Game.css";
import { controls } from "./Controls";
import { utils, _T, type HighScoreEntry } from "./Platform";
import { getHelpText } from "./Help";
import { GamepadControls, GamepadReader, parseGamepadMappings, type GamepadAction, type GamepadMapping } from "./Gamepad";
import { GamepadSetup } from "./GamepadSetup";
import arrowLeft from "./assets/arrow-left-3.png";
import arrowRight from "./assets/arrow-right-3.png";
import arrowUp from "./assets/arrow-up-3.png";
import arrowDown from "./assets/arrow-down-3.png";
import helpImage from "./assets/help.png";

declare const APP_VERSION: string;

type Point = [number, number];
type BlockColors = { center: string; top: string; bottom: string; leftright: string };

export const ColorEnums = Object.freeze({
    "EMPTY": 0,
    "BORDER": 1,
    "ORANGE": 2,
    "BLUE": 3,
    "YELLOW": 4,
    "CYAN": 5,
    "RED": 6,
    "GREEN": 7,
    "PURBLE": 8
});

const StateEnums = Object.freeze({
    "GAMEOVER": 0,
    "NEWBLOCK": 1,
    "DROPONEROW": 3,
    "SOFTDROP": 4,
    "MOVEDOWN": 5
});

export class Playground {
    width: number;
    height: number;
    rows: number[][];
    scrollRows: number[];

    constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
        this.rows = new Array(this.height);
        this.scrollRows = [];
        for (let i = 0; i < this.height; i++) {
            this.rows[i] = new Array(this.width).fill(ColorEnums.EMPTY);
        }
    }

    isFree(x: number, y: number): boolean {
        return this.getColor(x, y) === ColorEnums.EMPTY;
    }

    getColor(x: number, y: number): number {
        if (x >= 0 && x < this.width && y >= 0 && y < this.height) {
            return this.rows[y][x];
        }
        return ColorEnums.BORDER;
    }

    setColor(x: number, y: number, c: number): void {
        this.rows[y][x] = c;
    }

    clearFullRows() {
        let fullRows = 0;
        for (let y = 0; y < this.height; y++) {
            let hasFree = this.rows[y].some(c => c === ColorEnums.EMPTY);
            if (!hasFree) {
                fullRows += 1;
                this.scrollRows.push(y);
                for (let x = 0; x < this.width; x++) {
                    this.rows[y][x] = ColorEnums.EMPTY;
                }
            }
        }
        return fullRows;
    }

    hasDropRows() {
        return this.scrollRows.length > 0;
    }

    dropOneRow() {
        let y = this.scrollRows.shift();
        if (y) {
            while (y > 0) {
                for (let x = 0; x < this.width; x++) {
                    this.rows[y][x] = this.rows[y - 1][x];
                }
                y -= 1;
            }
            return true;
        }
        return false;
    }

}

export abstract class Block {
    x: number;
    y: number;
    orientation: number;
    color: number;

    constructor() {
        this.x = 0;
        this.y = 0;
        this.orientation = 0;
        this.color = ColorEnums.BORDER;
    }

    // --- public overrides

    abstract getRelativePoints(orientation: number): Point[];

    // --- public members

    placeFirstRow(playground: Playground) {
        let firstRowsOccupied = playground.rows[0].some( c => c !== ColorEnums.EMPTY);
        return !firstRowsOccupied && this._place(playground, 4, 0, 0);
    }

    rotateRight(playground: Playground): boolean {
        return this.move(playground, this.x, this.y, this._getNextRightOrientation());
    }

    move(playground: Playground, x?: number, y?: number, o?: number) {
        if (o === undefined) {
            o = this.orientation;
        }
        if (y === undefined) {
            y = this.y;
        }
        x = (x === undefined) ? this.x : x;
        if (this._place(playground, x, y, o)) {
            return true;
        }
        return false;
    }

    moveLeft(playground: Playground) {
        return this._place(playground, this.x - 1, this.y, this.orientation);
    }

    moveRight(playground: Playground) {
        return this._place(playground, this.x + 1, this.y, this.orientation);
    }

    moveDown(playground: Playground) {
        return this._place(playground, this.x, this.y + 1, this.orientation);
    }

    stop(playground: Playground) {
        let points = this.getRelativePoints(this.orientation);
        points.forEach(p => {
            playground.setColor(this.x + p[0], this.y + p[1], this.color);
        });
    }

    // --- private members

    _place(playground: Playground, x: number, y: number, orientation: number) {
        if (this._canPlace(playground, x, y, orientation)) {
            this.x = x;
            this.y = y;
            this.orientation = orientation;
            return true;
        }
        return false;
    }

    _canPlace(playground: Playground, x: number, y: number, orientation: number) {
        let points = this.getRelativePoints(orientation);
        let isBlocked = points.some(p => {
            return !playground.isFree(x + p[0], y + p[1]);
        });
        return !isBlocked;
    }

    _getNextRightOrientation() {
        return (this.orientation + 1) % 4;
    }
}

export class LBlock extends Block {

    constructor() {
        super();
        this.color = ColorEnums.ORANGE;
    }

    rotateRight(playground: Playground) {
        if (!super.rotateRight(playground)) {
            if (this.orientation == 0 && this.x == 0) {
                return this.move(playground, this.x + 1, this.y, this._getNextRightOrientation());
            }
            else if (this.orientation == 2 && this.x == playground.width - 2) {
                if (this.move(playground, this.x - 1, this.y, this._getNextRightOrientation())) {
                    this.move(playground, this.x + 1, this.y);
                    return true;
                }
            }
            return false;
        }
        return true;
    }

    getRelativePoints(o: number): Point[] {
        let pts: Point[];
        switch (o) {
            case 0:
                pts = [[0, 0], [1, 0], [1, 1], [1, 2]];
                break;
            case 1:
                pts = [[-1, 2], [0, 2], [1, 2], [1, 1]];
                break;
            case 2:
                pts = [[0, 0], [0, 1], [0, 2], [1, 2]];
                break;
            case 3:
                pts = [[0, 0], [1, 0], [2, 0], [0, 1]];
                break;
            default:
                throw new Error(`Invalid block orientation: ${o}`);
        }
        return pts;
    }
}

export class JBlock extends Block {
    constructor() {
        super();
        this.color = ColorEnums.BLUE;
    }

    rotateRight(playground: Playground) {
        if (!super.rotateRight(playground)) {
            if (this.orientation == 0 && this.x == 1) {
                if (this.move(playground, this.x + 1, this.y, this._getNextRightOrientation())) {
                    this.move(playground, this.x - 1, this.y);
                    return true;
                }
            }
            else if (this.orientation == 2 && this.x == playground.width -  1) {
                return this.move(playground, this.x - 1, this.y, this._getNextRightOrientation());
            }
            return false;
        }
        return true;
    }

    getRelativePoints(o: number): Point[] {
        let pts: Point[];
        switch (o) {
            case 0:
                pts = [[-1, 0], [0, 0], [-1, 1], [-1, 2]];
                break;
            case 1:
                pts = [[-2, 0], [-1, 0], [0, 0], [0, 1]];
                break;
            case 2:
                pts = [[0, 0], [0, 1], [0, 2], [-1, 2]];
                break;
            case 3:
                pts = [[-1, 1], [-1, 2], [0, 2], [1, 2]];
                break;
            default:
                throw new Error(`Invalid block orientation: ${o}`);
        }
        return pts;
    }
}

export class OBlock extends Block {
    constructor() {
        super();
        this.color = ColorEnums.YELLOW;
    }

    getRelativePoints(_o: number): Point[] {
        return [[0, 0], [1, 0], [0, 1], [1, 1]];
    }

}

export class ZBlock extends Block {
    constructor() {
        super();
        this.color = ColorEnums.RED;
    }

    rotateRight(playground: Playground) {
        if (!super.rotateRight(playground)) {
            if ((this.orientation == 1 || this.orientation == 3) && this.x == playground.width - 1) {
                if (this.move(playground, this.x - 1, this.y, this._getNextRightOrientation())) {
                    this.move(playground, this.x + 1, this.y);
                    return true;
                }
            }
            return false;
        }
        return true;
    }

    getRelativePoints(o: number): Point[] {
        let pts: Point[];
        switch (o) {
            case 0:
            case 2:
                pts = [[-1, 0], [0, 0], [0, 1], [1, 1]];
                break;
            case 1:
            case 3:
                pts = [[0, 0], [0, 1], [-1, 1], [-1, 2]];
                break;
            default:
                throw new Error(`Invalid block orientation: ${o}`);
        }
        return pts;
    }
}

export class SBlock extends Block {
    constructor() {
        super();
        this.color = ColorEnums.GREEN;
    }

    rotateRight(playground: Playground) {
        if (!super.rotateRight(playground)) {
            if ((this.orientation == 1 || this.orientation == 3) && this.x == 0) {
                if (this.move(playground, this.x + 1, this.y, this._getNextRightOrientation())) {
                    this.move(playground, this.x - 1, this.y);
                    return true;
                }
            }
            return false;
        }
        return true;
    }

    getRelativePoints(o: number): Point[] {
        let pts: Point[];
        switch (o) {
            case 0:
            case 2:
                pts = [[0, 0], [1, 0], [-1, 1], [0, 1]];
                break;
            case 1:
            case 3:
                pts = [[0, 0], [0, 1], [1, 1], [1, 2]];
                break;
            default:
                throw new Error(`Invalid block orientation: ${o}`);
        }
        return pts;
    }
}

export class TBlock extends Block {
    constructor() {
        super();
        this.color = ColorEnums.PURBLE;
    }

    rotateRight(playground: Playground) {
        if (!super.rotateRight(playground)) {
            if (this.orientation == 0 && this.x == playground.width - 1) {
                return this.move(playground, this.x - 1, this.y, this._getNextRightOrientation());
            }
            else if (this.orientation == 2 && this.x == 0) {
                return this.move(playground, this.x + 1, this.y, this._getNextRightOrientation());
            }
            return false;
        }
        return true;
    }

    getRelativePoints(o: number): Point[] {
        let pts: Point[];
        switch (o) {
            case 0:
                pts = [[0, 0], [0, 1], [0, 2], [-1, 1]];
                break;
            case 1:
                pts = [[0, 0], [0, 1], [-1, 1], [1, 1]];
                break;
            case 2:
                pts = [[0, 0], [0, 1], [1, 1], [0, 2]];
                break;
            case 3:
                pts = [[0, 1], [-1, 1], [1, 1], [0, 2]];
                break;
            default:
                throw new Error(`Invalid block orientation: ${o}`);
        }
        return pts;
    }

}

export class IBlock extends Block {
    constructor() {
        super();
        this.color = ColorEnums.CYAN;
    }

    rotateRight(playground: Playground) {
        if (!super.rotateRight(playground)) {
            if ((this.orientation == 2 || this.orientation == 0) && this.x < 2) {
                return this.move(playground, 2, this.y, this._getNextRightOrientation());
            }
            else if ((this.orientation == 2 || this.orientation == 0) && this.x == playground.width - 1) {
                return this.move(playground, this.x - 1, this.y, this._getNextRightOrientation());
            }
            return false;
        }
        return true;
    }

    getRelativePoints(o: number): Point[] {
        let pts: Point[];
        switch (o) {
            case 0:
            case 2:
                pts = [[0, 0], [0, 1], [0, 2], [0, 3]];
                break;
            case 1:
            case 3:
                pts = [[0, 2], [-1, 2], [-2, 2], [1, 2]];
                break;
            default:
                throw new Error(`Invalid block orientation: ${o}`);
        }
        return pts;
    }
}

export const tetris = (() => {

    "use strict";

    // --- UI elements

    let canvas: HTMLCanvasElement;
    let scoreDiv: HTMLDivElement;
    let levelDiv: HTMLDivElement;
    let linesDiv: HTMLDivElement;
    let gameOverDiv: HTMLDivElement;
    let newGameButton: HTMLButtonElement;
    let canvasNextBlock: HTMLCanvasElement;
    let highScoreDiv: HTMLDivElement;
    let addHighScoreDiv: HTMLDivElement;
    let inputUserName: HTMLInputElement;
    let helpDiv: HTMLDialogElement | undefined;
    let gamepadSetup: GamepadSetup | undefined;
    let gamepadControls: GamepadControls;
    let gamepadMappings = new Map<string, GamepadMapping>();
    let gamepadKey: string | undefined;
    let lastGamepadDirection: "left" | "right" = "left";
    let hasStarted = false;
    let pausedBeforeHelp: boolean;

    // --- state
    const version = APP_VERSION;
    let block: Block | undefined;
    let nextBlock: Block | undefined;
    let blockMoveDownCount: number;
    let isPaused: boolean;
    let isHelpPage: boolean;
    let playground: Playground;
    let score: number;
    let lines: number;
    let level: number;
    let state: number;
    let blockTouchY: number | undefined;

    let speed: number[];
    let clearPoints: { x: number; y: number }[];
    let moveDownFrameCount: number;
    let canvasArrowUp: boolean | undefined;
    let keyPressedCount: number;
    let keyPressedMax: number;
    let keyPressed: string | undefined;
    let dirtyBorder: boolean;
    let dirtyPlayground: boolean;
    let dirtyBlock: boolean;
    let dirtyNextBlock: boolean;

    let pixelPerField: number;
    let borderWidth: number;

    let colorMap: Record<number, BlockColors>;

    let highScores: HighScoreEntry[];

    let lastActionTime: number | undefined;
    let lastActionElapsed: number;

    const gamepadStorageKey = "tetris-classic-gamepad-mappings";
    const gamepadReader = new GamepadReader(
        () => Array.from(navigator.getGamepads?.() ?? []),
        error => console.warn("Unable to read gamepads", error),
    );

    const saveGamepadMapping = (id: string, mapping: GamepadMapping | undefined): boolean => {
        const updated = new Map(gamepadMappings);
        if (mapping) updated.set(id, mapping);
        else updated.delete(id);
        try {
            localStorage.setItem(gamepadStorageKey, JSON.stringify([...updated]));
        } catch (error) {
            console.error("Unable to save gamepad mapping", error);
            return false;
        }
        gamepadControls.setMapping(id, mapping);
        return true;
    };

    const setGamepadKey = (key: string) => {
        gamepadKey = key;
        keyPressed = key;
        canvasArrowUp = key === "ArrowUp";
        keyPressedMax = 100;
        keyPressedCount = keyPressedMax;
    };

    const clearGamepadKey = () => {
        if (gamepadKey && keyPressed === gamepadKey) {
            keyPressed = undefined;
            if (gamepadKey === "ArrowUp") canvasArrowUp = undefined;
        }
        gamepadKey = undefined;
    };

    const suspendGamepad = () => {
        gamepadControls.suspend();
        clearGamepadKey();
    };

    const onGamepadChange = (action: GamepadAction, pressed: boolean) => {
        if (!pressed) {
            const key = action === "left" ? "ArrowLeft" : action === "right" ? "ArrowRight" : undefined;
            if (key && gamepadKey === key) {
                if (keyPressed === key) keyPressed = undefined;
                gamepadKey = undefined;
            }
            return;
        }
        if (action === "pause") {
            if (state !== StateEnums.GAMEOVER) {
                isPaused = !isPaused;
                suspendGamepad();
            }
            return;
        }
        if (action === "rotate" && !hasStarted && state === StateEnums.GAMEOVER) {
            render(StateEnums.NEWBLOCK);
            return;
        }
        if (isPaused || (state !== StateEnums.MOVEDOWN && state !== StateEnums.SOFTDROP)) return;
        if (action === "left" || action === "right") lastGamepadDirection = action;
        const key = action === "left" ? "ArrowLeft" : action === "right" ? "ArrowRight" :
            action === "rotate" ? "ArrowUp" : "ArrowDown";
        setGamepadKey(key);
    };

    const restoreGamepadMovement = () => {
        if (isPaused || state !== StateEnums.MOVEDOWN || keyPressed) return;
        const preferred = lastGamepadDirection;
        const other = preferred === "left" ? "right" : "left";
        const direction = gamepadControls.isPressed(preferred) ? preferred :
            gamepadControls.isPressed(other) ? other : undefined;
        if (direction) setGamepadKey(direction === "left" ? "ArrowLeft" : "ArrowRight");
    };

    const increaseLevel = () => {
        level += 1;
        levelDiv.textContent = _T("INFO_LEVEL_1", level);
    };

    // --- drawing canvas

    const drawRect = (ctx: CanvasRenderingContext2D, x: number, y: number, c: number) => {
        ctx.fillStyle = colorMap[c].center;
        ctx.beginPath();
        ctx.fillRect(x + borderWidth, y + borderWidth, pixelPerField - borderWidth * 2, pixelPerField - borderWidth);

        ctx.fillStyle = colorMap[c].top;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + borderWidth, y + borderWidth);
        ctx.lineTo(x + pixelPerField - borderWidth, y + borderWidth);
        ctx.lineTo(x + pixelPerField, y);
        ctx.fill();

        ctx.fillStyle = colorMap[c].bottom;
        ctx.beginPath();
        ctx.moveTo(x, y + pixelPerField);
        ctx.lineTo(x + borderWidth, y + pixelPerField - borderWidth);
        ctx.lineTo(x + pixelPerField - borderWidth, y + pixelPerField - borderWidth);
        ctx.lineTo(x + pixelPerField, y + pixelPerField);
        ctx.fill();

        ctx.fillStyle = colorMap[c].leftright;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + borderWidth, y + borderWidth);
        ctx.lineTo(x + borderWidth, y + pixelPerField - borderWidth);
        ctx.lineTo(x, y + pixelPerField);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x + pixelPerField, y);
        ctx.lineTo(x + pixelPerField - borderWidth, y + borderWidth);
        ctx.lineTo(x + pixelPerField - borderWidth, y + pixelPerField - borderWidth);
        ctx.lineTo(x + pixelPerField, y + pixelPerField);
        ctx.fill();
    };

    const drawNextBlock = (ctx: CanvasRenderingContext2D) => {
        if (!nextBlock) return;
        const preview = nextBlock;
        let offx = pixelPerField;
        let offy = offx;
        let points = preview.getRelativePoints(preview.orientation);
        points.forEach(p => {
            let x = offx + (preview.x + p[0]) * pixelPerField;
            let y = offy + (preview.y + p[1]) * pixelPerField;
            drawRect(ctx, x, y, preview.color);
        });
    };

    const drawBlock = (ctx: CanvasRenderingContext2D) => {
        if (!block) return;
        const activeBlock = block;
        clearPoints.forEach(p => {
            ctx.clearRect(p.x, p.y, pixelPerField, pixelPerField);
        });
        clearPoints = [];
        let offx = pixelPerField;
        let offy = offx;
        let points = activeBlock.getRelativePoints(activeBlock.orientation);
        points.forEach(p => {
            let x = offx + (activeBlock.x + p[0]) * pixelPerField;
            let y = offy + (activeBlock.y + p[1]) * pixelPerField;
            drawRect(ctx, x, y, activeBlock.color);
            clearPoints.push({ "x": x, "y": y });
        });
    };

    const drawBorder = (ctx: CanvasRenderingContext2D) => {
        const width = pixelPerField * (playground.width + 2);
        const height = pixelPerField * (playground.height + 2);
        ctx.fillStyle = colorMap[ColorEnums.BORDER].center;
        ctx.fillRect(0, 0, width, pixelPerField);
        ctx.fillRect(0, height - pixelPerField, width, pixelPerField);
        ctx.fillRect(0, pixelPerField, pixelPerField, height - 2 * pixelPerField);
        ctx.fillRect(width - pixelPerField, pixelPerField, pixelPerField, height - 2 * pixelPerField);

        ctx.lineWidth = borderWidth;
        ctx.strokeStyle = colorMap[ColorEnums.BORDER].top;
        ctx.strokeRect(borderWidth / 2, borderWidth / 2, width - borderWidth, height - borderWidth);
        ctx.strokeStyle = colorMap[ColorEnums.BORDER].bottom;
        const innerEdge = pixelPerField - borderWidth / 2;
        ctx.strokeRect(innerEdge, innerEdge, width - 2 * innerEdge, height - 2 * innerEdge);
    };

    const drawPlayground = (ctx: CanvasRenderingContext2D) => {
        let offx = pixelPerField;
        let offy = offx;
        ctx.clearRect(offx, offy, playground.width * pixelPerField, playground.height * pixelPerField);
        for (let y = 0; y < playground.height; y++) {
            for (let x = 0; x < playground.width; x++) {
                let c = playground.getColor(x, y);
                if (c != ColorEnums.EMPTY) {
                    drawRect(ctx, offx + x * pixelPerField, offy + y * pixelPerField, c);
                }
            }
        }
    };

    const moveDown = () => {
        if (!block) return;
        if (block.moveDown(playground)) {
            dirtyBlock = true;
            return;
        }
        if (state == StateEnums.SOFTDROP && keyPressed != "ArrowDown") {
            moveDownFrameCount++;
            if (moveDownFrameCount < speed[Math.min(29, level)]) {
                return;
            }
            moveDownFrameCount = 0;
        }
        keyPressed = undefined;
        block.stop(playground);
        block = undefined;
        clearPoints = [];
        dirtyPlayground = true;
        let scores = [40, 100, 300, 1200];
        let fullRows = playground.clearFullRows();
        if (fullRows > 0) {
            score += scores[fullRows - 1] * (level + 1);
            lines += fullRows;
            if (lines >= (level + 1) * 10) {
                increaseLevel();
            }
        }
        scoreDiv.textContent = _T("INFO_SCORE_1", score);
        linesDiv.textContent = _T("INFO_LINES_1", lines);
        if (playground.hasDropRows()) {
            state = StateEnums.DROPONEROW;
        }
        else {
            placeNewBlock();
        }
    };

    const draw = () => {
        window.requestAnimationFrame(draw);
        const gamepads = gamepadReader.poll();
        const focused = document.hasFocus() && !document.hidden;
        gamepadSetup?.poll(gamepads, focused);
        const now = performance.now();
        if (lastActionTime == undefined) {
            lastActionTime = now;
            lastActionElapsed = 0;
            return;
        }
        lastActionElapsed += now - lastActionTime;
        lastActionTime = now;
        while (lastActionElapsed > 16.66) {
            const target = document.activeElement;
            const editing = target instanceof HTMLElement &&
                (target.isContentEditable || !!target.closest("input, textarea, select"));
            const enabled = focused && !isHelpPage && !editing;
            gamepadControls.poll(gamepads, enabled);
            if (!enabled) clearGamepadKey();
            restoreGamepadMovement();
            actionAndDraw();
            lastActionElapsed -= 16.66;
        }
    };

    const actionAndDraw = () => {
        if (isPaused) {
            return;
        }
        // game logic
        action();
        // drawing
        let ctx = getCanvasContext(canvas);
        if (dirtyBorder) {
            drawBorder(ctx);
            dirtyBorder = false;
        }
        if (dirtyPlayground && playground) {
            drawPlayground(ctx);
            dirtyPlayground = false;
        }
        if (dirtyBlock && block) {
            drawBlock(ctx);
            dirtyBlock = false;
        }
        if (dirtyNextBlock && nextBlock) {
            let ctxnext = getCanvasContext(canvasNextBlock);
            ctxnext.clearRect(0, 0, canvas.width, canvas.height);
            drawNextBlock(ctxnext);
            dirtyNextBlock = false;
        }
    };

    // --- action phase

    const action = () => {
        if (state == StateEnums.NEWBLOCK) {
            placeNewBlock();
        }
        else if (state == StateEnums.SOFTDROP) {
            if (keyPressed && keyPressed != "ArrowDown") {
                state = StateEnums.MOVEDOWN;
                if (keyPressed != "ArrowLeft" && keyPressed != "ArrowRight") {
                    keyPressed = undefined;
                    canvasArrowUp = undefined;
                }
                moveDownFrameCount = 0;
            }
            else {
                moveDown();
            }
        }
        else if (state == StateEnums.DROPONEROW) {
            if (!playground.dropOneRow()) {
                placeNewBlock();
            }
            else {
                dirtyPlayground = true;
            }
        }
        else if (state == StateEnums.MOVEDOWN) {
            if (!block) return;
            let speedcnt = speed[Math.min(29, level)];
            if (blockMoveDownCount < 3) {
                speedcnt = speed[Math.min(5, level)];
            }
            let skipMoveDown = false;
            if (keyPressed) {
                keyPressedCount++;
                if (keyPressedCount >= keyPressedMax) {
                    let update = false;
                    if (keyPressed === "ArrowLeft") {
                        update = block.moveLeft(playground);
                    }
                    else if (keyPressed === "ArrowRight") {
                        update = block.moveRight(playground);
                    }
                    else if (keyPressed === "ArrowUp" || keyPressed === "a") {
                        update = block.rotateRight(playground);
                        if (canvasArrowUp) {
                            keyPressed = undefined;
                            canvasArrowUp = undefined;
                        }
                    }
                    if (update) {
                        dirtyBlock = true;
                        if (keyPressedMax > 16) {
                            keyPressedMax = 16;
                        }
                        else {
                            keyPressedMax = 6;
                        }
                        keyPressedCount = 0;
                        skipMoveDown = true;
                    }
                }
                if (keyPressed === "ArrowDown" || keyPressed === " ") {
                    state = StateEnums.SOFTDROP;
                    keyPressed = undefined;
                    skipMoveDown = true;
                }
            }
            if (!skipMoveDown) {
                moveDownFrameCount++;
                if (moveDownFrameCount >= speedcnt) {
                    moveDownFrameCount = 0;
                    moveDown();
                    blockMoveDownCount++;
                }
            }
        }
    };

    // --- block methods

    const createNewBlock = () => {
        let idx = Math.floor(Math.random() * 7);
        switch (idx) {
            case 0:
                return new LBlock();
            case 1:
                return new JBlock();
            case 2:
                return new IBlock();
            case 3:
                return new TBlock();
            case 4:
                return new ZBlock();
            case 5:
                return new SBlock();
            default:
                return new OBlock();
        }
    };

    const placeNewBlock = () => {
        block = undefined;
        let newBlock;
        clearPoints = [];
        if (nextBlock) {
            newBlock = nextBlock;
            nextBlock = createNewBlock();
        }
        else {
            newBlock = createNewBlock();
            nextBlock = createNewBlock();
        }
        if (newBlock.placeFirstRow(playground)) {
            block = newBlock;
            state = StateEnums.MOVEDOWN;
            moveDownFrameCount = 0;
            keyPressedCount = 0;
            dirtyBlock = true;
            dirtyNextBlock = true;
            blockMoveDownCount = 0;
        }
        else {
            gameOverDiv.textContent = _T("INFO_GAME_OVER");
            gameOverDiv.style.visibility = "visible";
            newGameButton.style.visibility = "visible";
            state = StateEnums.GAMEOVER;
            utils.fetchHighScores()
                .then(h => {
                    highScores = h;
                    if (score > 0 && (highScores.length < 10 || highScores[9].score < score)) {
                        addHighScoreDiv.style.visibility = "visible";
                        if (!utils.is_mobile()) {
                            inputUserName.focus();
                        }
                    }
                    else {
                        highScoreDiv.style.visibility = highScores.length > 0 ? "visible" : "hidden";
                    }
                })
                .catch((err) => console.error(err));
        }
    };

    // --- rendering HTML elements

    const createImage = (parent: HTMLElement, url: string, size: number, action: string, title: string) => {
        let img = controls.create(parent, "img");
        if (title) {
            img.title = title;
            img.alt = title;
        }
        img.src = url;
        img.height = size;
        img.width = size;
        img.addEventListener("mousedown", e => {
            e.preventDefault();
            gamepadKey = undefined;
            keyPressed = action;
            keyPressedMax = 100;
            keyPressedCount = keyPressedMax;
        });
        img.addEventListener("mouseup", e => {
            e.preventDefault();
            if (!gamepadKey) keyPressed = undefined;
        });
        img.addEventListener("touchstart", e => {
            e.preventDefault();
            gamepadKey = undefined;
            keyPressed = action;
            keyPressedMax = 100;
            keyPressedCount = keyPressedMax;
        }, { passive: false });
        img.addEventListener("touchend", e => {
            e.preventDefault();
            if (!gamepadKey) keyPressed = undefined;
        }, { passive: false });
        img.addEventListener("touchcancel", e => {
            e.preventDefault();
            if (!gamepadKey) keyPressed = undefined;
        }, { passive: false });
    };

    const renderHighScoreEntries = () => {
        controls.removeAllChildren(highScoreDiv);
        highScoreDiv.style.visibility = "hidden";
        utils.fetchHighScores()
            .then(h => {
                highScores = h;
                let pos = 1;
                highScores.forEach(hs => {
                    let e = controls.createDiv(highScoreDiv, "highscore border-bottom border-secondary");
                    e.textContent = `${pos}. ${hs.name} - ${hs.score}`;
                    let lstr = _T("TEXT_LINES");
                    if (hs.lines == 1) lstr = _T("TEXT_LINE");
                    const dstr = utils.format_date_string(hs.created);
                    e.title = _T("INFO_HIGHSCORE_1_2_3_4_5", hs.score, hs.level, hs.lines, lstr, dstr);
                    pos++;
                });
                if (highScores.length > 0 && (!utils.is_mobile() || state === StateEnums.GAMEOVER)) {
                    highScoreDiv.style.visibility = "visible";
                }
            })
            .catch((err) => console.error(err));
    };

    const renderHighScores = (parent: HTMLElement) => {
        highScoreDiv = controls.createDiv(parent, "highscores bg-dark text-body border border-secondary rounded p-2");
        highScoreDiv.style.visibility = "hidden";
        addHighScoreDiv = controls.createDiv(parent, "addhighscore bg-dark text-body border border-secondary rounded p-2");
        addHighScoreDiv.style.visibility = "hidden";
        let msg = controls.createDiv(addHighScoreDiv, "mb-2");
        msg.textContent = _T("INFO_CONGRAT_HIGHSCORE");
        inputUserName = controls.createInputField(addHighScoreDiv, _T("TEXT_NAME"), addHighScore, "form-control form-control-sm username-input", 10, 10);
        inputUserName.placeholder = _T("TEXT_NAME");
        renderHighScoreEntries();
    };

    const onUpdateHelp = (show: boolean) => {
        if (!show && helpDiv) {
            helpDiv.close();
            helpDiv.remove();
            helpDiv = undefined;
            gamepadSetup = undefined;
            isHelpPage = false;
            isPaused = pausedBeforeHelp;
        } else if (show && !helpDiv) {
            pausedBeforeHelp = isPaused;
            isHelpPage = true;
            isPaused = true;
            suspendGamepad();
            keyPressed = undefined;
            helpDiv = controls.create(document.body, "dialog", "help-dialog col-11 col-md-8 col-lg-6 border-0 rounded bg-body text-body");
            helpDiv.setAttribute("aria-label", _T("BUTTON_HELP"));
            helpDiv.addEventListener("cancel", event => {
                event.preventDefault();
                onUpdateHelp(false);
            });
            helpDiv.addEventListener("keydown", event => {
                if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    onUpdateHelp(false);
                }
            });
            const header = controls.createDiv(helpDiv, "help-dialog-header d-flex align-items-center justify-content-between gap-2");
            controls.create(header, "h2", "h5 mb-0", _T("BUTTON_HELP"));
            const closeButton = controls.createButton(header, "", () => onUpdateHelp(false), undefined, "btn-close");
            const isGerman = utils.get_locale().toLowerCase().startsWith("de");
            const closeLabel = isGerman ? "Hilfe schließen" : "Close help";
            closeButton.setAttribute("aria-label", closeLabel);
            closeButton.title = closeLabel;
            const contentDiv = controls.createDiv(helpDiv, "help-dialog-body");
            const helpContent = controls.createDiv(contentDiv, "text-break");
            helpContent.innerHTML = getHelpText(utils.get_locale());
            const setup = controls.create(contentDiv, "section");
            gamepadSetup = new GamepadSetup(setup, utils.get_locale(), saveGamepadMapping, id => gamepadMappings.has(id));
            controls.create(contentDiv, "p", "small text-body-secondary mt-3 mb-2",
                `Copyright 2026-2027 ${_T("COPYRIGHT")}`);
            controls.create(contentDiv, "small", "d-block text-body-secondary", `Tetris Classic v${version}`);
            const footer = controls.createDiv(helpDiv, "help-dialog-footer");
            controls.createButton(footer, isGerman ? "Schließen" : "Close", () => onUpdateHelp(false), undefined, "btn btn-secondary");
            helpDiv.showModal();
            closeButton.focus();
        }
    };

    const renderHelp = (parent: HTMLElement) => {
        const helpButton = controls.create(parent, "button", "help-button btn p-0 border-0 bg-transparent");
        helpButton.type = "button";
        helpButton.setAttribute("aria-label", _T("BUTTON_HELP"));
        controls.createImg(helpButton, undefined, 24, 24, helpImage, _T("BUTTON_HELP"));
        helpButton.addEventListener("click", () => onUpdateHelp(true));
    };

    const onCanvasTouchStart = (e: TouchEvent) => {
        e.preventDefault();
        const touches = e.changedTouches;
        if (touches.length === 1 && state != StateEnums.GAMEOVER && block) {
            gamepadKey = undefined;
            const activeBlock = block;
            const touch = touches[0];
            const rect = canvas.getBoundingClientRect();
            const tx = touch.clientX - rect.x;
            const ty = touch.clientY - rect.y;
            const offx = pixelPerField;
            const offy = offx;
            const points = activeBlock.getRelativePoints(activeBlock.orientation);
            let pminx = Number.MAX_SAFE_INTEGER,
                pminy = Number.MAX_SAFE_INTEGER,
                pmaxx = 0,
                pmaxy = 0;
            points.forEach(p => {
                const x = offx + (activeBlock.x + p[0]) * pixelPerField;
                const y = offy + (activeBlock.y + p[1]) * pixelPerField;
                pminx = Math.min(x, pminx);
                pmaxx = Math.max(x, pmaxx);
                pminy = Math.min(y, pminy);
                pmaxy = Math.max(y, pmaxy);
            });
            keyPressed = undefined;
            blockTouchY = undefined;
            if (tx >= pminx - pixelPerField && tx <= pmaxx + 2 * pixelPerField &&
                ty >= pminy - pixelPerField && ty <= pmaxy + 2 * pixelPerField) {
                blockTouchY = touch.clientY;
            }
            else if (tx < pminx) {
                keyPressed = "ArrowLeft";
            }
            else if (tx > pmaxx + pixelPerField) {
                keyPressed = "ArrowRight";
            }
            if (keyPressed) {
                keyPressedMax = 100;
                keyPressedCount = keyPressedMax;
            }
        }
    };

    const onCanvasTouchEnd = (e: TouchEvent) => {
        e.preventDefault();
        if (gamepadKey && blockTouchY === undefined) return;
        gamepadKey = undefined;
        keyPressed = undefined;
        const touches = e.changedTouches;
        if (blockTouchY !== undefined && blockTouchY > 0 && touches.length === 1 && state != StateEnums.GAMEOVER) {
            const touch = touches[0];
            const diff = touch.clientY - blockTouchY;
            if (diff < pixelPerField) {
                canvasArrowUp = true;
                keyPressed = "ArrowUp";
            }
            else if (diff > 3 * pixelPerField) {
                keyPressed = "ArrowDown";
            }
            if (keyPressed) {
                keyPressedMax = 100;
                keyPressedCount = keyPressedMax;
            }
        }
        blockTouchY = undefined;
    };

    const renderTetris = (parent: HTMLElement) => {
        renderHelp(parent);
        renderHighScores(parent);
        let info = controls.createDiv(parent, "info text-body");
        scoreDiv = controls.createDiv(info);
        scoreDiv.textContent = _T("INFO_SCORE_1", score);
        levelDiv = controls.createDiv(info);
        levelDiv.textContent = _T("INFO_LEVEL_1", level);
        linesDiv = controls.createDiv(info);
        linesDiv.textContent = _T("INFO_LINES_1", lines);
        let nextDiv = controls.createDiv(info);
        nextDiv.textContent = _T("INFO_NEXT_FORM");

        gameOverDiv = controls.createDiv(parent, "gameover bg-dark text-body border border-secondary rounded p-2");
        gameOverDiv.style.visibility = "hidden";

        canvasNextBlock = controls.create(info, "canvas", "nextblock");
        canvasNextBlock.width = pixelPerField * 6;
        canvasNextBlock.height = pixelPerField * 6;

        const arrowDiv = controls.createDiv(info, "arrow-div");
        let arrowDivLeft = controls.createDiv(arrowDiv, "arrow-left border border-success rounded");
        createImage(arrowDivLeft, arrowLeft, 32, "ArrowLeft", _T("BUTTON_LEFT"));
        let arrowDivRight = controls.createDiv(arrowDiv, "arrow-right border border-success rounded");
        createImage(arrowDivRight, arrowRight, 32, "ArrowRight", _T("BUTTON_RIGHT"));
        let arrowDivUp = controls.createDiv(arrowDiv, "arrow-up border border-success rounded");
        createImage(arrowDivUp, arrowUp, 32, "ArrowUp", _T("BUTTON_ROTATE"));
        let arrowDivDown = controls.createDiv(arrowDiv, "arrow-down border border-success rounded");
        createImage(arrowDivDown, arrowDown, 32, "ArrowDown", _T("BUTTON_DROP"));

        canvas = controls.create(parent, "canvas", "playground");
        canvas.width = pixelPerField * (playground.width + 2);
        canvas.height = pixelPerField * (playground.height + 2);

        canvas.addEventListener("touchstart", onCanvasTouchStart, { passive: false });
        canvas.addEventListener("touchend", onCanvasTouchEnd, { passive: false });
        canvas.addEventListener("touchcancel", onCanvasTouchEnd, { passive: false });
        canvas.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });

        newGameButton = controls.createButton(info, _T("BUTTON_NEW_GAME"), () => { render(StateEnums.NEWBLOCK); }, "newgame", "newgame btn btn-primary");
        newGameButton.style.visibility = "hidden";
    };

    const render = (startState: number) => {
        if (startState !== StateEnums.GAMEOVER) hasStarted = true;
        gamepadKey = undefined;
        playground = new Playground(10, 20);

        colorMap = {};
        colorMap[ColorEnums.ORANGE] = {
            center: "#f0a000", leftright: "#d89000", top: "#fbe3b3", bottom: "#795000"
        };
        colorMap[ColorEnums.CYAN] = {
            center: "#00f0f0", leftright: "#00d8d8", top: "#b3fbfb", bottom: "#007878"
        };
        colorMap[ColorEnums.RED] = {
            center: "#f00000", leftright: "#d80000", top: "#fbb3b3", bottom: "#780000"
        };
        colorMap[ColorEnums.GREEN] = {
            center: "#00f000", leftright: "#00d800", top: "#b3fbb3", bottom: "#007800"
        };
        colorMap[ColorEnums.PURBLE] = {
            center: "#a000f0", leftright: "#9000d8", top: "#e3b3fb", bottom: "#500078"
        };
        colorMap[ColorEnums.YELLOW] = {
            center: "#f0f000", leftright: "#d8d800", top: "#fbfbb3", bottom: "#787800"
        };
        colorMap[ColorEnums.BLUE] = {
            center: "#0000f0", leftright: "#0000d8", top: "#b3b3fb", bottom: "#000078"
        };
        colorMap[ColorEnums.BORDER] = {
            center: "#787878", leftright: "#a1a2a1", top: "#d7d7d7", bottom: "#373737"
        };

        speed = [
            48, // level 0
            43, // level 1
            38, // level 2
            33, // level 3
            28, // level 4
            23, // level 5
            18, // level 6
            13, // level 7
            8,  // level 8
            6,  // level 9
            5, 5, 5, // level 10 - 12
            4, 4, 4, // level 13 - 15
            3, 3, 3, // level 16-18
            2, 2, 2, 2, 2, 2, 2, 2, 2, 2, // level 19-28
            1]; // level 29+

        state = startState;
        score = 0;
        level = 0;
        lines = 0;

        blockMoveDownCount = 0;
        isPaused = false;
        isHelpPage = false;
        canvasArrowUp = undefined;
        blockTouchY = undefined;
        keyPressed = undefined;
        keyPressedCount = 0;
        keyPressedMax = 100;
        moveDownFrameCount = 0;
        clearPoints = [];
        block = undefined;
        nextBlock = undefined;
        dirtyBorder = true;
        dirtyPlayground = true;
        dirtyBlock = true;
        dirtyNextBlock = true;

        controls.removeAllChildren(document.body);
        const wrapBody = controls.createDiv(document.body, "wrap-body");
        wrapBody.id = "wrap-body-id";
        const all = controls.createDiv(wrapBody);
        renderTetris(all);

        if (startState === StateEnums.GAMEOVER) {
            showStartScreen();
        }
    };

    const showStartScreen = () => {
        nextBlock = createNewBlock();
        const colors = [ColorEnums.BLUE, ColorEnums.CYAN, ColorEnums.GREEN, ColorEnums.ORANGE, ColorEnums.PURBLE, ColorEnums.RED, ColorEnums.YELLOW];
        for (let y = 0; y < playground.height; y++) {
            const t = Math.floor(Math.random() * colors.length);
            const x = Math.floor(Math.random() * playground.width);
            playground.setColor(x, y, colors[t]);
        }
        newGameButton.style.visibility = "visible";
        dirtyPlayground = true;
        dirtyNextBlock = true;
    };

    const renderInit = () => {
        const startState = StateEnums.GAMEOVER;
        render(startState);
        window.requestAnimationFrame(draw);
    };

    // --- callbacks

    const addHighScore = () => {
        const name = inputUserName.value.trim();
        if (name.length > 0) {
            utils.fetchJson("/api/tetris/highscore", {
                method: "POST",
                headers: {
                    "Accept": "application/json",
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ "Name": name, "Score": score, "Lines": lines, "Level": level })
            })
                .then(() => {
                    addHighScoreDiv.style.visibility = "hidden";
                    renderHighScoreEntries();
                })
                .catch((err) => console.error(err));
        }
    };

    // --- initialization

    const initKeyDownEvent = () => {
        document.addEventListener("keydown", e => {
            if (isHelpPage) return;
            if (state != StateEnums.GAMEOVER) {
                gamepadKey = undefined;
                if (e.key.startsWith("Arrow")) {
                    e.preventDefault();
                }
                if (keyPressed != e.key) {
                    keyPressed = e.key;
                    keyPressedMax = 100;
                    keyPressedCount = keyPressedMax;
                }
            }
        });
        document.addEventListener("keyup", (e) => {
            if (isHelpPage) return;
            if (e.key == "h" && addHighScoreDiv && addHighScoreDiv.style.visibility === "hidden") {
                onUpdateHelp(true);
                return;
            }
            if (state != StateEnums.GAMEOVER) {
                if (e.key.startsWith("Arrow")) {
                    e.preventDefault();
                }
                if (e.key == "l") {
                    increaseLevel();
                }
                if (!gamepadKey) keyPressed = undefined;
            }
            if (e.key == "p") {
                isPaused = !isPaused;
                suspendGamepad();
            }
        });
    };

    const init = () => {
        try {
            const stored = localStorage.getItem(gamepadStorageKey);
            if (stored !== null) gamepadMappings = parseGamepadMappings(stored);
        } catch (error) {
            console.warn("Unable to load gamepad mappings", error);
        }
        gamepadControls = new GamepadControls(onGamepadChange, gamepadMappings);
        window.addEventListener("blur", suspendGamepad);
        document.addEventListener("visibilitychange", () => {
            lastActionTime = undefined;
            lastActionElapsed = 0;
            if (document.hidden) suspendGamepad();
        });
        if (utils.is_mobile()) {
            pixelPerField = 18;
            borderWidth = 2;
        }
        else {
            pixelPerField = 24;
            borderWidth = 3;
        }
        initKeyDownEvent();
        renderInit();
    };

    // --- public API

    return {
        init: init
    };
})();

function getCanvasContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D rendering is unavailable.");
    return context;
}