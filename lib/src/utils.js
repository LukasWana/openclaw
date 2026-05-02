"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CONFIG_DIR = exports.isPlainObject = exports.formatTerminalLink = exports.clamp = void 0;
exports.ensureDir = ensureDir;
exports.pathExists = pathExists;
exports.clampNumber = clampNumber;
exports.clampInt = clampInt;
exports.escapeRegExp = escapeRegExp;
exports.safeParseJson = safeParseJson;
exports.isRecord = isRecord;
exports.normalizeE164 = normalizeE164;
exports.sleep = sleep;
exports.sliceUtf16Safe = sliceUtf16Safe;
exports.truncateUtf16Safe = truncateUtf16Safe;
exports.resolveUserPath = resolveUserPath;
exports.resolveConfigDir = resolveConfigDir;
exports.resolveHomeDir = resolveHomeDir;
exports.shortenHomePath = shortenHomePath;
exports.shortenHomeInString = shortenHomeInString;
exports.displayPath = displayPath;
exports.displayString = displayString;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const home_dir_js_1 = require("./infra/home-dir.js");
const plain_object_js_1 = require("./infra/plain-object.js");
Object.defineProperty(exports, "isPlainObject", { enumerable: true, get: function () { return plain_object_js_1.isPlainObject; } });
const terminal_link_js_1 = require("./terminal/terminal-link.js");
Object.defineProperty(exports, "formatTerminalLink", { enumerable: true, get: function () { return terminal_link_js_1.formatTerminalLink; } });
async function ensureDir(dir) {
    await node_fs_1.default.promises.mkdir(dir, { recursive: true });
}
/**
 * Check if a file or directory exists at the given path.
 */
async function pathExists(targetPath) {
    try {
        await node_fs_1.default.promises.access(targetPath);
        return true;
    }
    catch {
        return false;
    }
}
function clampNumber(value, min, max) {
    return Math.max(min, Math.min(max, value));
}
function clampInt(value, min, max) {
    return clampNumber(Math.floor(value), min, max);
}
/** Alias for clampNumber (shorter, more common name) */
exports.clamp = clampNumber;
/**
 * Escapes special regex characters in a string so it can be used in a RegExp constructor.
 */
function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
/**
 * Safely parse JSON, returning null on error instead of throwing.
 */
function safeParseJson(raw) {
    try {
        return JSON.parse(raw);
    }
    catch {
        return null;
    }
}
/**
 * Type guard for Record<string, unknown> (less strict than isPlainObject).
 * Accepts any non-null object that isn't an array.
 */
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function normalizeE164(number) {
    const withoutPrefix = number.replace(/^[a-z][a-z0-9-]*:/i, "").trim();
    const digits = withoutPrefix.replace(/[^\d+]/g, "");
    if (digits.startsWith("+")) {
        return `+${digits.slice(1)}`;
    }
    return `+${digits}`;
}
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
function isHighSurrogate(codeUnit) {
    return codeUnit >= 0xd800 && codeUnit <= 0xdbff;
}
function isLowSurrogate(codeUnit) {
    return codeUnit >= 0xdc00 && codeUnit <= 0xdfff;
}
function sliceUtf16Safe(input, start, end) {
    const len = input.length;
    let from = start < 0 ? Math.max(len + start, 0) : Math.min(start, len);
    let to = end === undefined ? len : end < 0 ? Math.max(len + end, 0) : Math.min(end, len);
    if (to < from) {
        const tmp = from;
        from = to;
        to = tmp;
    }
    if (from > 0 && from < len) {
        const codeUnit = input.charCodeAt(from);
        if (isLowSurrogate(codeUnit) && isHighSurrogate(input.charCodeAt(from - 1))) {
            from += 1;
        }
    }
    if (to > 0 && to < len) {
        const codeUnit = input.charCodeAt(to - 1);
        if (isHighSurrogate(codeUnit) && isLowSurrogate(input.charCodeAt(to))) {
            to -= 1;
        }
    }
    return input.slice(from, to);
}
function truncateUtf16Safe(input, maxLen) {
    const limit = Math.max(0, Math.floor(maxLen));
    if (input.length <= limit) {
        return input;
    }
    return sliceUtf16Safe(input, 0, limit);
}
function resolveUserPath(input, env = process.env, homedir = node_os_1.default.homedir) {
    if (!input) {
        return "";
    }
    return (0, home_dir_js_1.resolveHomeRelativePath)(input, { env, homedir });
}
function resolveConfigDir(env = process.env, homedir = node_os_1.default.homedir) {
    const override = env.OPENCLAW_STATE_DIR?.trim();
    if (override) {
        return resolveUserPath(override, env, homedir);
    }
    const configPath = env.OPENCLAW_CONFIG_PATH?.trim();
    if (configPath) {
        return node_path_1.default.dirname(resolveUserPath(configPath, env, homedir));
    }
    const newDir = node_path_1.default.join((0, home_dir_js_1.resolveRequiredHomeDir)(env, homedir), ".openclaw");
    try {
        const hasNew = node_fs_1.default.existsSync(newDir);
        if (hasNew) {
            return newDir;
        }
    }
    catch {
        // best-effort
    }
    return newDir;
}
function resolveHomeDir() {
    return (0, home_dir_js_1.resolveEffectiveHomeDir)(process.env, node_os_1.default.homedir);
}
function resolveHomeDisplayPrefix() {
    const home = resolveHomeDir();
    if (!home) {
        return undefined;
    }
    const explicitHome = process.env.OPENCLAW_HOME?.trim();
    if (explicitHome) {
        return { home, prefix: "$OPENCLAW_HOME" };
    }
    return { home, prefix: "~" };
}
function shortenHomePath(input) {
    if (!input) {
        return input;
    }
    const display = resolveHomeDisplayPrefix();
    if (!display) {
        return input;
    }
    const { home, prefix } = display;
    if (input === home) {
        return prefix;
    }
    if (input.startsWith(`${home}/`) || input.startsWith(`${home}\\`)) {
        return `${prefix}${input.slice(home.length)}`;
    }
    return input;
}
function shortenHomeInString(input) {
    if (!input) {
        return input;
    }
    const display = resolveHomeDisplayPrefix();
    if (!display) {
        return input;
    }
    return input.split(display.home).join(display.prefix);
}
function displayPath(input) {
    return shortenHomePath(input);
}
function displayString(input) {
    return shortenHomeInString(input);
}
// Configuration root; can be overridden via OPENCLAW_STATE_DIR.
exports.CONFIG_DIR = resolveConfigDir();
