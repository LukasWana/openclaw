"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeTtsAutoMode = void 0;
exports.resolveConfiguredTtsMode = resolveConfiguredTtsMode;
exports.shouldAttemptTtsPayload = shouldAttemptTtsPayload;
const node_fs_1 = require("node:fs");
const node_path_1 = __importDefault(require("node:path"));
const utils_js_1 = require("../utils.js");
const tts_auto_mode_js_1 = require("./tts-auto-mode.js");
var tts_auto_mode_js_2 = require("./tts-auto-mode.js");
Object.defineProperty(exports, "normalizeTtsAutoMode", { enumerable: true, get: function () { return tts_auto_mode_js_2.normalizeTtsAutoMode; } });
function resolveConfiguredTtsMode(cfg) {
    return cfg.messages?.tts?.mode ?? "final";
}
function resolveTtsPrefsPathValue(prefsPath) {
    if (prefsPath?.trim()) {
        return (0, utils_js_1.resolveUserPath)(prefsPath.trim());
    }
    const envPath = process.env.OPENCLAW_TTS_PREFS?.trim();
    if (envPath) {
        return (0, utils_js_1.resolveUserPath)(envPath);
    }
    return node_path_1.default.join((0, utils_js_1.resolveConfigDir)(process.env), "settings", "tts.json");
}
function readTtsPrefsAutoMode(prefsPath) {
    try {
        if (!(0, node_fs_1.existsSync)(prefsPath)) {
            return undefined;
        }
        const prefs = JSON.parse((0, node_fs_1.readFileSync)(prefsPath, "utf8"));
        const auto = (0, tts_auto_mode_js_1.normalizeTtsAutoMode)(prefs.tts?.auto);
        if (auto) {
            return auto;
        }
        if (typeof prefs.tts?.enabled === "boolean") {
            return prefs.tts.enabled ? "always" : "off";
        }
    }
    catch {
        return undefined;
    }
    return undefined;
}
function shouldAttemptTtsPayload(params) {
    const sessionAuto = (0, tts_auto_mode_js_1.normalizeTtsAutoMode)(params.ttsAuto);
    if (sessionAuto) {
        return sessionAuto !== "off";
    }
    const raw = params.cfg.messages?.tts;
    const prefsAuto = readTtsPrefsAutoMode(resolveTtsPrefsPathValue(raw?.prefsPath));
    if (prefsAuto) {
        return prefsAuto !== "off";
    }
    const configuredAuto = (0, tts_auto_mode_js_1.normalizeTtsAutoMode)(raw?.auto);
    if (configuredAuto) {
        return configuredAuto !== "off";
    }
    return raw?.enabled === true;
}
