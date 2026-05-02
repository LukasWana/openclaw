"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveBrowserOpenCommand = resolveBrowserOpenCommand;
exports.detectBrowserOpenSupport = detectBrowserOpenSupport;
exports.openUrl = openUrl;
exports.openUrlInBackground = openUrlInBackground;
const exec_js_1 = require("../process/exec.js");
const detect_binary_js_1 = require("./detect-binary.js");
const wsl_js_1 = require("./wsl.js");
function shouldSkipBrowserOpenInTests() {
    if (process.env.VITEST) {
        return true;
    }
    return process.env.NODE_ENV === "test";
}
async function resolveBrowserOpenCommand() {
    const platform = process.platform;
    const hasDisplay = Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
    const isSsh = Boolean(process.env.SSH_CLIENT) ||
        Boolean(process.env.SSH_TTY) ||
        Boolean(process.env.SSH_CONNECTION);
    if (isSsh && !hasDisplay && platform !== "win32") {
        return { argv: null, reason: "ssh-no-display" };
    }
    if (platform === "win32") {
        return {
            argv: ["explorer.exe"],
            command: "explorer.exe",
        };
    }
    if (platform === "darwin") {
        const hasOpen = await (0, detect_binary_js_1.detectBinary)("open");
        return hasOpen ? { argv: ["open"], command: "open" } : { argv: null, reason: "missing-open" };
    }
    if (platform === "linux") {
        const wsl = await (0, wsl_js_1.isWSL)();
        if (!hasDisplay && !wsl) {
            return { argv: null, reason: "no-display" };
        }
        if (wsl) {
            const hasWslview = await (0, detect_binary_js_1.detectBinary)("wslview");
            if (hasWslview) {
                return { argv: ["wslview"], command: "wslview" };
            }
            if (!hasDisplay) {
                return { argv: null, reason: "wsl-no-wslview" };
            }
        }
        const hasXdgOpen = await (0, detect_binary_js_1.detectBinary)("xdg-open");
        return hasXdgOpen
            ? { argv: ["xdg-open"], command: "xdg-open" }
            : { argv: null, reason: "missing-xdg-open" };
    }
    return { argv: null, reason: "unsupported-platform" };
}
async function detectBrowserOpenSupport() {
    const resolved = await resolveBrowserOpenCommand();
    if (!resolved.argv) {
        return { ok: false, reason: resolved.reason };
    }
    return { ok: true, command: resolved.command };
}
async function openUrl(url) {
    if (shouldSkipBrowserOpenInTests()) {
        return false;
    }
    const resolved = await resolveBrowserOpenCommand();
    if (!resolved.argv) {
        return false;
    }
    const command = [...resolved.argv];
    command.push(url);
    try {
        await (0, exec_js_1.runCommandWithTimeout)(command, { timeoutMs: 5000 });
        return true;
    }
    catch {
        return false;
    }
}
async function openUrlInBackground(url) {
    if (shouldSkipBrowserOpenInTests()) {
        return false;
    }
    if (process.platform !== "darwin") {
        return false;
    }
    const resolved = await resolveBrowserOpenCommand();
    if (!resolved.argv || resolved.command !== "open") {
        return false;
    }
    try {
        await (0, exec_js_1.runCommandWithTimeout)(["open", "-g", url], { timeoutMs: 5000 });
        return true;
    }
    catch {
        return false;
    }
}
