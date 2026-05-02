"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEGACY_CONFIG_MIGRATIONS_RUNTIME_TTS = void 0;
const legacy_shared_js_1 = require("../../../config/legacy.shared.js");
const prototype_keys_js_1 = require("../../../config/prototype-keys.js");
const LEGACY_TTS_PROVIDER_KEYS = ["openai", "elevenlabs", "microsoft", "edge"];
const LEGACY_TTS_PLUGIN_IDS = new Set(["voice-call"]);
function hasLegacyTtsProviderKeys(value) {
    const tts = (0, legacy_shared_js_1.getRecord)(value);
    if (!tts) {
        return false;
    }
    return LEGACY_TTS_PROVIDER_KEYS.some((key) => Object.prototype.hasOwnProperty.call(tts, key));
}
function hasLegacyPluginEntryTtsProviderKeys(value) {
    const entries = (0, legacy_shared_js_1.getRecord)(value);
    if (!entries) {
        return false;
    }
    return Object.entries(entries).some(([pluginId, entryValue]) => {
        if ((0, prototype_keys_js_1.isBlockedObjectKey)(pluginId) || !LEGACY_TTS_PLUGIN_IDS.has(pluginId)) {
            return false;
        }
        const entry = (0, legacy_shared_js_1.getRecord)(entryValue);
        const config = (0, legacy_shared_js_1.getRecord)(entry?.config);
        return hasLegacyTtsProviderKeys(config?.tts);
    });
}
function getOrCreateTtsProviders(tts) {
    const providers = (0, legacy_shared_js_1.getRecord)(tts.providers) ?? {};
    tts.providers = providers;
    return providers;
}
function mergeLegacyTtsProviderConfig(tts, legacyKey, providerId) {
    const legacyValue = (0, legacy_shared_js_1.getRecord)(tts[legacyKey]);
    if (!legacyValue) {
        return false;
    }
    const providers = getOrCreateTtsProviders(tts);
    const existing = (0, legacy_shared_js_1.getRecord)(providers[providerId]) ?? {};
    const merged = structuredClone(existing);
    (0, legacy_shared_js_1.mergeMissing)(merged, legacyValue);
    providers[providerId] = merged;
    delete tts[legacyKey];
    return true;
}
function migrateLegacyTtsConfig(tts, pathLabel, changes) {
    if (!tts) {
        return;
    }
    const movedOpenAI = mergeLegacyTtsProviderConfig(tts, "openai", "openai");
    const movedElevenLabs = mergeLegacyTtsProviderConfig(tts, "elevenlabs", "elevenlabs");
    const movedMicrosoft = mergeLegacyTtsProviderConfig(tts, "microsoft", "microsoft");
    const movedEdge = mergeLegacyTtsProviderConfig(tts, "edge", "microsoft");
    if (movedOpenAI) {
        changes.push(`Moved ${pathLabel}.openai → ${pathLabel}.providers.openai.`);
    }
    if (movedElevenLabs) {
        changes.push(`Moved ${pathLabel}.elevenlabs → ${pathLabel}.providers.elevenlabs.`);
    }
    if (movedMicrosoft) {
        changes.push(`Moved ${pathLabel}.microsoft → ${pathLabel}.providers.microsoft.`);
    }
    if (movedEdge) {
        changes.push(`Moved ${pathLabel}.edge → ${pathLabel}.providers.microsoft.`);
    }
}
const LEGACY_TTS_RULES = [
    {
        path: ["messages", "tts"],
        message: 'messages.tts.<provider> keys (openai/elevenlabs/microsoft/edge) are legacy; use messages.tts.providers.<provider>. Run "openclaw doctor --fix".',
        match: (value) => hasLegacyTtsProviderKeys(value),
    },
    {
        path: ["plugins", "entries"],
        message: 'plugins.entries.voice-call.config.tts.<provider> keys (openai/elevenlabs/microsoft/edge) are legacy; use plugins.entries.voice-call.config.tts.providers.<provider>. Run "openclaw doctor --fix".',
        match: (value) => hasLegacyPluginEntryTtsProviderKeys(value),
    },
];
exports.LEGACY_CONFIG_MIGRATIONS_RUNTIME_TTS = [
    (0, legacy_shared_js_1.defineLegacyConfigMigration)({
        id: "tts.providers-generic-shape",
        describe: "Move legacy bundled TTS config keys into messages.tts.providers",
        legacyRules: LEGACY_TTS_RULES,
        apply: (raw, changes) => {
            const messages = (0, legacy_shared_js_1.getRecord)(raw.messages);
            migrateLegacyTtsConfig((0, legacy_shared_js_1.getRecord)(messages?.tts), "messages.tts", changes);
            const plugins = (0, legacy_shared_js_1.getRecord)(raw.plugins);
            const pluginEntries = (0, legacy_shared_js_1.getRecord)(plugins?.entries);
            if (!pluginEntries) {
                return;
            }
            for (const [pluginId, entryValue] of Object.entries(pluginEntries)) {
                if ((0, prototype_keys_js_1.isBlockedObjectKey)(pluginId) || !LEGACY_TTS_PLUGIN_IDS.has(pluginId)) {
                    continue;
                }
                const entry = (0, legacy_shared_js_1.getRecord)(entryValue);
                const config = (0, legacy_shared_js_1.getRecord)(entry?.config);
                migrateLegacyTtsConfig((0, legacy_shared_js_1.getRecord)(config?.tts), `plugins.entries.${pluginId}.config.tts`, changes);
            }
        },
    }),
];
