"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMachineDisplayName = getMachineDisplayName;
const node_child_process_1 = require("node:child_process");
const node_os_1 = __importDefault(require("node:os"));
const node_util_1 = require("node:util");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const execFileAsync = (0, node_util_1.promisify)(node_child_process_1.execFile);
let cachedPromise = null;
async function tryScutil(key) {
    try {
        const { stdout } = await execFileAsync("/usr/sbin/scutil", ["--get", key], {
            timeout: 1000,
            windowsHide: true,
        });
        const value = (0, string_coerce_js_1.normalizeOptionalString)(stdout ?? "") ?? "";
        return value.length > 0 ? value : null;
    }
    catch {
        return null;
    }
}
function fallbackHostName() {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(node_os_1.default.hostname()) ?? "";
    return trimmed.replace(/\.local$/i, "") || "openclaw";
}
async function getMachineDisplayName() {
    if (cachedPromise) {
        return cachedPromise;
    }
    cachedPromise = (async () => {
        if (process.env.VITEST || process.env.NODE_ENV === "test") {
            return fallbackHostName();
        }
        if (process.platform === "darwin") {
            const computerName = await tryScutil("ComputerName");
            if (computerName) {
                return computerName;
            }
            const localHostName = await tryScutil("LocalHostName");
            if (localHostName) {
                return localHostName;
            }
        }
        return fallbackHostName();
    })();
    return cachedPromise;
}
