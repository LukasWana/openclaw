"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeWindowsArgv = normalizeWindowsArgv;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeWindowsArgv(argv) {
    if (process.platform !== "win32") {
        return argv;
    }
    if (argv.length < 2) {
        return argv;
    }
    const stripControlChars = (value) => {
        let out = "";
        for (let i = 0; i < value.length; i += 1) {
            const code = value.charCodeAt(i);
            if (code >= 32 && code !== 127) {
                out += value[i];
            }
        }
        return out;
    };
    const normalizeArg = (value) => stripControlChars(value)
        .replace(/^['"]+|['"]+$/g, "")
        .trim();
    const normalizeCandidate = (value) => normalizeArg(value).replace(/^\\\\\\?\\/, "");
    const execPath = normalizeCandidate(process.execPath);
    const execPathLower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(execPath);
    const execBase = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.basename(execPath));
    const isExecPath = (value) => {
        if (!value) {
            return false;
        }
        const normalized = normalizeCandidate(value);
        if (!normalized) {
            return false;
        }
        const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalized);
        return (lower === execPathLower ||
            node_path_1.default.basename(lower) === execBase ||
            lower.endsWith("\\node.exe") ||
            lower.endsWith("/node.exe") ||
            lower.includes("node.exe") ||
            (node_path_1.default.basename(lower) === "node.exe" && node_fs_1.default.existsSync(normalized)));
    };
    const next = [...argv];
    for (let i = 1; i <= 3 && i < next.length;) {
        if (isExecPath(next[i])) {
            next.splice(i, 1);
            continue;
        }
        i += 1;
    }
    const filtered = next.filter((arg, index) => index === 0 || !isExecPath(arg));
    if (filtered.length < 3) {
        return filtered;
    }
    const cleaned = [...filtered];
    for (let i = 2; i < cleaned.length;) {
        const arg = cleaned[i];
        if (!arg || arg.startsWith("-")) {
            i += 1;
            continue;
        }
        if (isExecPath(arg)) {
            cleaned.splice(i, 1);
            continue;
        }
        break;
    }
    return cleaned;
}
