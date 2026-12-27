export type GamepadSnapshot = Pick<Gamepad, "index" | "id" | "mapping" | "connected" | "axes" | "buttons">;
export type GamepadAction = "left" | "right" | "rotate" | "drop" | "pause";
export type GamepadBinding =
    | { type: "button"; index: number }
    | { type: "axis"; index: number; direction: -1 | 1; neutral: number };
export type GamepadMapping = Record<"left" | "right" | "rotate" | "drop", GamepadBinding> &
    Partial<Record<"pause", GamepadBinding>>;

export const gamepadActions: GamepadAction[] = ["left", "right", "rotate", "drop", "pause"];
const threshold = 0.5;
const releaseThreshold = 0.18;

export class GamepadReader {
    private errorReported = false;

    constructor(
        private readonly read: () => readonly (GamepadSnapshot | null)[],
        private readonly reportError: (error: unknown) => void,
    ) {}

    poll(): readonly (GamepadSnapshot | null)[] {
        try {
            const pads = this.read();
            this.errorReported = false;
            return pads;
        } catch (error) {
            if (!this.errorReported) this.reportError(error);
            this.errorReported = true;
            return [];
        }
    }
}

function isBinding(value: unknown): value is GamepadBinding {
    if (!value || typeof value !== "object") return false;
    const binding = value as Record<string, unknown>;
    if (typeof binding.index !== "number" || !Number.isSafeInteger(binding.index) || binding.index < 0) return false;
    if (binding.type === "button") return true;
    return binding.type === "axis" && (binding.direction === -1 || binding.direction === 1) &&
        typeof binding.neutral === "number" && Number.isFinite(binding.neutral) &&
        binding.neutral >= -1 && binding.neutral <= 1;
}

function sameBinding(a: GamepadBinding, b: GamepadBinding): boolean {
    return a.type === b.type && a.index === b.index &&
        (a.type === "button" || (b.type === "axis" && a.direction === b.direction));
}

export function isGamepadMapping(value: unknown): value is GamepadMapping {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const mapping = value as Record<string, unknown>;
    const bindings: GamepadBinding[] = [];
    for (const action of gamepadActions) {
        const binding = mapping[action];
        if (binding === undefined && action === "pause") continue;
        if (!isBinding(binding) || bindings.some(other => sameBinding(binding, other))) return false;
        bindings.push(binding);
    }
    return true;
}

export function parseGamepadMappings(json: string): Map<string, GamepadMapping> {
    const entries: unknown = JSON.parse(json);
    if (!Array.isArray(entries)) throw new Error("Invalid gamepad mappings.");
    const mappings = new Map<string, GamepadMapping>();
    for (const entry of entries) {
        if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== "string" ||
            !isGamepadMapping(entry[1]) || mappings.has(entry[0])) {
            throw new Error("Invalid gamepad mapping entry.");
        }
        mappings.set(entry[0], entry[1]);
    }
    return mappings;
}

function bindingPressed(pad: GamepadSnapshot, binding: GamepadBinding): boolean {
    if (binding.type === "button") return pad.buttons[binding.index]?.pressed === true;
    const value = pad.axes[binding.index];
    return value !== undefined && (value - binding.neutral) * binding.direction >= threshold;
}

function readPad(pad: GamepadSnapshot, mapping: GamepadMapping | undefined): Set<GamepadAction> {
    const active = new Set<GamepadAction>();
    if (mapping) {
        for (const action of gamepadActions) {
            const binding = mapping[action];
            if (binding && bindingPressed(pad, binding)) active.add(action);
        }
        return active;
    }
    const pressed = (index: number) => pad.buttons[index]?.pressed === true;
    if (pressed(14) || (pad.axes[0] ?? 0) <= -threshold) active.add("left");
    if (pressed(15) || (pad.axes[0] ?? 0) >= threshold) active.add("right");
    if (pressed(0) || pressed(12) || (pad.axes[1] ?? 0) <= -threshold) active.add("rotate");
    if (pressed(13) || (pad.axes[1] ?? 0) >= threshold) active.add("drop");
    if (pressed(9)) active.add("pause");
    return active;
}

export class GamepadControls {
    private readonly pads = new Map<number, { id: string; blocked: boolean }>();
    private readonly blockedIds = new Set<string>();
    private active = new Set<GamepadAction>();

    constructor(
        private readonly onChange: (action: GamepadAction, pressed: boolean) => void,
        private readonly mappings: Map<string, GamepadMapping>,
    ) {}

    isPressed(action: GamepadAction): boolean {
        return this.active.has(action);
    }

    setMapping(id: string, mapping: GamepadMapping | undefined): void {
        if (mapping) this.mappings.set(id, mapping);
        else this.mappings.delete(id);
        this.blockedIds.add(id);
        this.suspend();
    }

    suspend(): void {
        for (const state of this.pads.values()) state.blocked = true;
        const active = this.active;
        this.active = new Set();
        for (const action of active) this.onChange(action, false);
    }

    poll(gamepads: readonly (GamepadSnapshot | null)[], enabled: boolean): void {
        const seen = new Set<number>();
        const active = new Set<GamepadAction>();
        for (const pad of gamepads) {
            if (!pad || !pad.connected) continue;
            const mapping = this.mappings.get(pad.id);
            if (pad.mapping !== "standard" && !mapping) continue;
            seen.add(pad.index);
            let state = this.pads.get(pad.index);
            if (!state || state.id !== pad.id) {
                state = { id: pad.id, blocked: !!state || !enabled || this.blockedIds.has(pad.id) };
                this.pads.set(pad.index, state);
            }
            const current = readPad(pad, mapping);
            if (!enabled) state.blocked = true;
            else if (state.blocked && current.size === 0) {
                state.blocked = false;
                this.blockedIds.delete(pad.id);
            }
            if (enabled && !state.blocked) for (const action of current) active.add(action);
        }
        for (const index of this.pads.keys()) if (!seen.has(index)) this.pads.delete(index);
        const previous = this.active;
        this.active = active;
        for (const action of previous) if (!active.has(action)) this.onChange(action, false);
        for (const action of active) if (!previous.has(action)) this.onChange(action, true);
    }
}

export class GamepadCalibration {
    private readonly neutral: number[];
    private previousButtons: boolean[];
    private previousAxes: number[];
    private readonly bindings: Partial<Record<GamepadAction, GamepadBinding>> = {};
    private candidate: GamepadBinding | undefined;
    private candidateReleased = false;
    private step = 0;

    constructor(pad: GamepadSnapshot) {
        this.neutral = [...pad.axes];
        this.previousButtons = pad.buttons.map(button => button.pressed);
        this.previousAxes = [...pad.axes];
    }

    get action(): GamepadAction | undefined { return gamepadActions[this.step]; }
    get pending(): GamepadBinding | undefined { return this.candidate; }
    get mapping(): GamepadMapping | undefined {
        return !this.action && isGamepadMapping(this.bindings) ? this.bindings : undefined;
    }

    synchronize(pad: GamepadSnapshot): void {
        this.previousButtons = pad.buttons.map(button => button.pressed);
        this.previousAxes = [...pad.axes];
    }

    skip(): void {
        if (this.action === "pause") {
            this.candidate = undefined;
            this.candidateReleased = false;
            this.step++;
        }
    }

    retry(pad: GamepadSnapshot): void {
        this.candidate = undefined;
        this.candidateReleased = false;
        this.synchronize(pad);
    }

    poll(pad: GamepadSnapshot): "candidate" | "confirmed" | "duplicate" | undefined {
        const action = this.action;
        if (!action) return undefined;
        if (this.candidate) {
            const binding = this.candidate;
            const value = binding.type === "button"
                ? Number(pad.buttons[binding.index]?.pressed === true)
                : ((pad.axes[binding.index] ?? binding.neutral) - binding.neutral) * binding.direction;
            this.synchronize(pad);
            if (value <= releaseThreshold) this.candidateReleased = true;
            else if (this.candidateReleased && value >= threshold) {
                this.bindings[action] = binding;
                this.candidate = undefined;
                this.candidateReleased = false;
                this.step++;
                return "confirmed";
            }
            return undefined;
        }
        let binding: GamepadBinding | undefined;
        for (let index = 0; index < pad.buttons.length; index++) {
            if (pad.buttons[index].pressed && !this.previousButtons[index]) {
                binding = { type: "button", index };
                break;
            }
        }
        if (!binding) {
            for (let index = 0; index < pad.axes.length; index++) {
                const neutral = this.neutral[index];
                if (neutral === undefined) continue;
                const value = pad.axes[index] - neutral;
                const previous = (this.previousAxes[index] ?? neutral) - neutral;
                const direction = value < 0 ? -1 : 1;
                if (value * direction >= threshold && previous * direction < threshold) {
                    binding = { type: "axis", index, direction, neutral };
                    break;
                }
            }
        }
        this.synchronize(pad);
        if (!binding) return undefined;
        if (Object.values(this.bindings).some(other => sameBinding(binding, other))) return "duplicate";
        this.candidate = binding;
        this.candidateReleased = false;
        return "candidate";
    }
}
