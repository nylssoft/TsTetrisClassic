export type Picture = { url: string };
export type HighScoreEntry = { name: string; score: number; lines: number; level: number; created: string };

let locale: string;
let translations = new Map<string, string>();
const memoryStorage = new Map<string, string>();

function readStorage(scope: "sessionStorage" | "localStorage", key: string): string | null {
    try {
        return window[scope].getItem(key);
    } catch (error) {
        console.error(`Cannot read ${scope}:`, error);
        return memoryStorage.get(`${scope}:${key}`) ?? null;
    }
}

function writeStorage(scope: "sessionStorage" | "localStorage", key: string, value: string | null): void {
    try {
        if (value === null) window[scope].removeItem(key);
        else window[scope].setItem(key, value);
    } catch (error) {
        console.error(`Cannot update ${scope}:`, error);
        if (value === null) memoryStorage.delete(`${scope}:${key}`);
        else memoryStorage.set(`${scope}:${key}`, value);
    }
}

function record(value: unknown): Record<string, unknown> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        throw new Error("Invalid API response: expected an object.");
    }
    return value as Record<string, unknown>;
}

function text(value: unknown): string {
    if (typeof value !== "string") throw new Error("Invalid API response: expected a string.");
    return value;
}

function number(value: unknown): number {
    if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new Error("Invalid API response: expected a number.");
    }
    return value;
}

class HttpError extends Error {
    constructor(readonly status: number, message: string) {
        super(message);
    }
}

async function fetchJson(url: string, init?: RequestInit): Promise<unknown> {
    const response = await fetch(url, init);
    if (!response.ok) throw new HttpError(response.status, `${url}: ${response.status} ${response.statusText}`);
    return response.json();
}

function getAuthenticationToken(): string | undefined {
    if (readStorage("sessionStorage", "pin-required") === "true") return undefined;
    const stored = readStorage("sessionStorage", "pwdman-state");
    if (!stored) return undefined;
    const state = record(JSON.parse(stored));
    if (!state.requiresPin && !state.requiresPass2 && typeof state.token === "string" && state.token.length > 0) {
        return state.token;
    }
    return undefined;
}

async function authenticateLongLivedToken(): Promise<void> {
    if (getAuthenticationToken() || readStorage("sessionStorage", "pin-required") === "true") return;
    const pending = readStorage("sessionStorage", "pwdman-state");
    if (pending) {
        const state = record(JSON.parse(pending));
        if (state.requiresPin || state.requiresPass2) return;
    }
    const token = readStorage("localStorage", "pwdman-lltoken");
    if (!token) return;
    const clientInfo = readStorage("localStorage", "clientinfo");
    const uuid = clientInfo ? text(record(JSON.parse(clientInfo)).uuid) : "";
    let result: Record<string, unknown>;
    try {
        result = record(await fetchJson("/api/pwdman/auth/lltoken", { headers: { token, uuid } }));
    } catch (error) {
        console.error("Long-lived token authentication failed:", error);
        writeStorage("localStorage", "pwdman-lltoken", null);
        return;
    }
    if (result.requiresPin || result.requiresPass2) return;
    writeStorage("sessionStorage", "pwdman-state", JSON.stringify({
        token: result.token,
        userName: result.username,
        requiresPass2: result.requiresPass2,
    }));
    writeStorage("localStorage", "pwdman-lltoken", result.longLivedToken === null ? null : text(result.longLivedToken));
}

async function fetchAuthenticated(url: string, token?: string): Promise<unknown> {
    try {
        return await fetchJson(url, token ? { headers: { token } } : undefined);
    } catch (error) {
        if (!(error instanceof HttpError) || error.status !== 401 || !token) throw error;
        writeStorage("sessionStorage", "pwdman-state", null);
        await authenticateLongLivedToken();
        const replacement = getAuthenticationToken();
        if (replacement === token) throw error;
        return fetchJson(url, replacement ? { headers: { token: replacement } } : undefined);
    }
}

export const utils = {
    fetchJson,
    get_authentication_token: getAuthenticationToken,
    auth_lltoken: authenticateLongLivedToken,

    get_locale(): string {
        if (!locale) {
            locale = readStorage("localStorage", "locale") || readStorage("sessionStorage", "locale") || navigator.language;
        }
        return locale;
    },

    async set_locale(): Promise<void> {
        const language = this.get_locale();
        const url = text(await fetchJson(`/api/pwdman/locale/url/${encodeURIComponent(language)}`));
        const entries = record(await fetchJson(new URL(url, window.location.origin).href));
        translations = new Map(Object.entries(entries).map(([key, value]) => [key, text(value)]));
        writeStorage("sessionStorage", "locale", language);
        writeStorage("localStorage", "locale", language);
    },

    async fetchPictures(): Promise<Picture[]> {
        const model = record(await fetchAuthenticated("/api/pwdman/slideshow", getAuthenticationToken()));
        if (!Array.isArray(model.pictures)) throw new Error("Invalid slideshow response: expected pictures.");
        return model.pictures.map(value => ({ url: text(record(value).url) }));
    },

    async fetchHighScores(): Promise<HighScoreEntry[]> {
        const result = await fetchJson("/api/tetris/highscore");
        if (!Array.isArray(result)) throw new Error("Invalid high-score response: expected a list.");
        return result.map(value => {
            const entry = record(value);
            return {
                name: text(entry.name),
                score: number(entry.score),
                lines: number(entry.lines),
                level: number(entry.level),
                created: text(entry.created),
            };
        });
    },

    async fetchHelp(url: string): Promise<string> {
        return text(await fetchJson(url));
    },

    is_mobile(): boolean {
        return window.matchMedia("(max-width: 480px)").matches;
    },

    shuffle_array<T>(values: T[]): void {
        let current = values.length;
        while (current !== 0) {
            const random = Math.floor(Math.random() * current);
            current--;
            [values[current], values[random]] = [values[random], values[current]];
        }
    },

    format_date_string(date: string): string {
        return new Date(date).toLocaleString(this.get_locale());
    },

};

export function _T(key: string, ...args: (string | number)[]): string {
    const parts = key.split(":");
    const values = parts.length > 1 ? parts.slice(1).map(value => value.replaceAll("\\\\", "\\").replaceAll("\\;", ":")) : args;
    const template = translations.get(parts[0]) ?? parts[0];
    return template.replace(/\{(\d+)\}/g, (placeholder: string, index: string) => {
        const value = values[Number(index)];
        return value === undefined ? placeholder : String(value);
    });
}
