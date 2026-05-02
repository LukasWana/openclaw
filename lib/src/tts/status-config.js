"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveStatusTtsSnapshot = resolveStatusTtsSnapshot;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const tts_auto_mode_js_1 = require("./tts-auto-mode.js");
const DEFAULT_TTS_MAX_LENGTH = 1500;
const DEFAULT_TTS_SUMMARIZE = true;
function resolveConfiguredTtsAutoMode(raw) {
    return (0, tts_auto_mode_js_1.normalizeTtsAutoMode)(raw.auto) ?? (raw.enabled ? "always" : "off");
}
function normalizeConfiguredSpeechProviderId(providerId) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(providerId);
    if (!normalized) {
        return undefined;
    }
    return normalized === "edge" ? "microsoft" : normalized;
}
function resolveTtsPrefsPathValue(prefsPath) {
    const configuredPath = (0, string_coerce_js_1.normalizeOptionalString)(prefsPath);
    if (configuredPath) {
        return (0, utils_js_1.resolveUserPath)(configuredPath);
    }
    const envPath = (0, string_coerce_js_1.normalizeOptionalString)(process.env.OPENCLAW_TTS_PREFS);
    if (envPath) {
        return (0, utils_js_1.resolveUserPath)(envPath);
    }
    return node_path_1.default.join((0, utils_js_1.resolveConfigDir)(process.env), "settings", "tts.json");
}
function readPrefs(prefsPath) {
    try {
        if (!node_fs_1.default.existsSync(prefsPath)) {
            return {};
        }
        return JSON.parse(node_fs_1.default.readFileSync(prefsPath, "utf8"));
    }
    catch {
        return {};
    }
}
function resolveTtsAutoModeFromPrefs(prefs) {
    const auto = (0, tts_auto_mode_js_1.normalizeTtsAutoMode)(prefs.tts?.auto);
    if (auto) {
        return auto;
    }
    if (typeof prefs.tts?.enabled === "boolean") {
        return prefs.tts.enabled ? "always" : "off";
    }
    return undefined;
}
function resolveStatusTtsSnapshot(params) {
    const raw = params.cfg.messages?.tts ?? {};
    const prefsPath = resolveTtsPrefsPathValue(raw.prefsPath);
    const prefs = readPrefs(prefsPath);
    const autoMode = (0, tts_auto_mode_js_1.normalizeTtsAutoMode)(params.sessionAuto) ??
        resolveTtsAutoModeFromPrefs(prefs) ??
        resolveConfiguredTtsAutoMode(raw);
    if (autoMode === "off") {
        return null;
    }
    return {
        autoMode,
        provider: normalizeConfiguredSpeechProviderId(prefs.tts?.provider) ??
            normalizeConfiguredSpeechProviderId(raw.provider) ??
            "auto",
        maxLength: prefs.tts?.maxLength ?? DEFAULT_TTS_MAX_LENGTH,
        summarize: prefs.tts?.summarize ?? DEFAULT_TTS_SUMMARIZE,
    };
}
