"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetWSLStateForTests = resetWSLStateForTests;
exports.isWSLEnv = isWSLEnv;
exports.isWSLSync = isWSLSync;
exports.isWSL2Sync = isWSL2Sync;
exports.isWSL = isWSL;
const node_fs_1 = require("node:fs");
const promises_1 = __importDefault(require("node:fs/promises"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
let wslCached = null;
function resetWSLStateForTests() {
    wslCached = null;
}
function isWSLEnv() {
    if (process.env.WSL_INTEROP || process.env.WSL_DISTRO_NAME || process.env.WSLENV) {
        return true;
    }
    return false;
}
/**
 * Synchronously check if running in WSL.
 * Checks env vars first, then /proc/version.
 */
function isWSLSync() {
    if (process.platform !== "linux") {
        return false;
    }
    if (isWSLEnv()) {
        return true;
    }
    try {
        const release = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, node_fs_1.readFileSync)("/proc/version", "utf8"));
        return release.includes("microsoft") || release.includes("wsl");
    }
    catch {
        return false;
    }
}
/**
 * Synchronously check if running in WSL2.
 */
function isWSL2Sync() {
    if (!isWSLSync()) {
        return false;
    }
    try {
        const version = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, node_fs_1.readFileSync)("/proc/version", "utf8"));
        return version.includes("wsl2") || version.includes("microsoft-standard");
    }
    catch {
        return false;
    }
}
async function isWSL() {
    if (wslCached !== null) {
        return wslCached;
    }
    if (process.platform !== "linux") {
        wslCached = false;
        return wslCached;
    }
    if (isWSLEnv()) {
        wslCached = true;
        return wslCached;
    }
    try {
        const release = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(await promises_1.default.readFile("/proc/sys/kernel/osrelease", "utf8"));
        wslCached = release.includes("microsoft") || release.includes("wsl");
    }
    catch {
        wslCached = false;
    }
    return wslCached;
}
