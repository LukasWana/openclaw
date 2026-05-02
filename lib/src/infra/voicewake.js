"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.defaultVoiceWakeTriggers = defaultVoiceWakeTriggers;
exports.loadVoiceWakeConfig = loadVoiceWakeConfig;
exports.setVoiceWakeTriggers = setVoiceWakeTriggers;
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const json_files_js_1 = require("./json-files.js");
const DEFAULT_TRIGGERS = ["openclaw", "claude", "computer"];
function resolvePath(baseDir) {
    const root = baseDir ?? (0, paths_js_1.resolveStateDir)();
    return node_path_1.default.join(root, "settings", "voicewake.json");
}
function sanitizeTriggers(triggers) {
    const cleaned = (triggers ?? [])
        .map((w) => (0, string_coerce_js_1.normalizeOptionalString)(w) ?? "")
        .filter((w) => w.length > 0);
    return cleaned.length > 0 ? cleaned : DEFAULT_TRIGGERS;
}
const withLock = (0, json_files_js_1.createAsyncLock)();
function defaultVoiceWakeTriggers() {
    return [...DEFAULT_TRIGGERS];
}
async function loadVoiceWakeConfig(baseDir) {
    const filePath = resolvePath(baseDir);
    const existing = await (0, json_files_js_1.readJsonFile)(filePath);
    if (!existing) {
        return { triggers: defaultVoiceWakeTriggers(), updatedAtMs: 0 };
    }
    return {
        triggers: sanitizeTriggers(existing.triggers),
        updatedAtMs: typeof existing.updatedAtMs === "number" && existing.updatedAtMs > 0
            ? existing.updatedAtMs
            : 0,
    };
}
async function setVoiceWakeTriggers(triggers, baseDir) {
    const sanitized = sanitizeTriggers(triggers);
    const filePath = resolvePath(baseDir);
    return await withLock(async () => {
        const next = {
            triggers: sanitized,
            updatedAtMs: Date.now(),
        };
        await (0, json_files_js_1.writeJsonAtomic)(filePath, next);
        return next;
    });
}
