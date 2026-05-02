"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeLegacyTalkConfig = normalizeLegacyTalkConfig;
const node_util_1 = require("node:util");
const talk_js_1 = require("../../../config/talk.js");
function buildLegacyTalkProviderCompat(talk) {
    const compat = {};
    for (const key of ["voiceId", "voiceAliases", "modelId", "outputFormat", "apiKey"]) {
        if (talk[key] !== undefined) {
            compat[key] = talk[key];
        }
    }
    return Object.keys(compat).length > 0 ? compat : undefined;
}
function isRecord(value) {
    return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function normalizeLegacyTalkConfig(cfg, changes) {
    const rawTalk = cfg.talk;
    if (!isRecord(rawTalk)) {
        return cfg;
    }
    const normalizedTalk = (0, talk_js_1.normalizeTalkSection)(rawTalk) ?? {};
    const legacyProviderCompat = buildLegacyTalkProviderCompat(rawTalk);
    if (legacyProviderCompat) {
        normalizedTalk.providers = {
            ...normalizedTalk.providers,
            elevenlabs: {
                ...legacyProviderCompat,
                ...normalizedTalk.providers?.elevenlabs,
            },
        };
    }
    if (Object.keys(normalizedTalk).length === 0 || (0, node_util_1.isDeepStrictEqual)(normalizedTalk, rawTalk)) {
        return cfg;
    }
    changes.push("Normalized talk.provider/providers shape (trimmed provider ids and merged missing compatibility fields).");
    return {
        ...cfg,
        talk: normalizedTalk,
    };
}
