"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveTimeoutMs = resolveTimeoutMs;
exports.resolvePrompt = resolvePrompt;
exports.resolveMaxChars = resolveMaxChars;
exports.resolveMaxBytes = resolveMaxBytes;
exports.resolveCapabilityConfig = resolveCapabilityConfig;
exports.resolveScopeDecision = resolveScopeDecision;
exports.resolveModelEntries = resolveModelEntries;
exports.resolveConcurrency = resolveConcurrency;
exports.resolveEntriesWithActiveFallback = resolveEntriesWithActiveFallback;
const globals_js_1 = require("../globals.js");
const defaults_js_1 = require("./defaults.js");
const entry_capabilities_js_1 = require("./entry-capabilities.js");
const provider_id_js_1 = require("./provider-id.js");
const scope_js_1 = require("./scope.js");
function resolveTimeoutMs(seconds, fallbackSeconds) {
    const value = typeof seconds === "number" && Number.isFinite(seconds) ? seconds : fallbackSeconds;
    return Math.max(1000, Math.floor(value * 1000));
}
function resolvePrompt(capability, prompt, maxChars) {
    const base = prompt?.trim() || defaults_js_1.DEFAULT_PROMPT[capability];
    if (!maxChars || capability === "audio") {
        return base;
    }
    return `${base} Respond in at most ${maxChars} characters.`;
}
function resolveMaxChars(params) {
    const { capability, entry, cfg } = params;
    const configured = entry.maxChars ?? params.config?.maxChars ?? cfg.tools?.media?.[capability]?.maxChars;
    if (typeof configured === "number") {
        return configured;
    }
    return defaults_js_1.DEFAULT_MAX_CHARS_BY_CAPABILITY[capability];
}
function resolveMaxBytes(params) {
    const configured = params.entry.maxBytes ??
        params.config?.maxBytes ??
        params.cfg.tools?.media?.[params.capability]?.maxBytes;
    if (typeof configured === "number") {
        return configured;
    }
    return defaults_js_1.DEFAULT_MAX_BYTES[params.capability];
}
function resolveCapabilityConfig(cfg, capability) {
    return cfg.tools?.media?.[capability];
}
function resolveScopeDecision(params) {
    return (0, scope_js_1.resolveMediaUnderstandingScope)({
        scope: params.scope,
        sessionKey: params.ctx.SessionKey,
        channel: params.ctx.Surface ?? params.ctx.Provider,
        chatType: (0, scope_js_1.normalizeMediaUnderstandingChatType)(params.ctx.ChatType),
    });
}
function resolveModelEntries(params) {
    const { cfg, capability, config } = params;
    const sharedModels = cfg.tools?.media?.models ?? [];
    const entries = [
        ...(config?.models ?? []).map((entry) => ({ entry, source: "capability" })),
        ...sharedModels.map((entry) => ({ entry, source: "shared" })),
    ];
    if (entries.length === 0) {
        return [];
    }
    return entries
        .filter(({ entry, source }) => {
        const caps = (0, entry_capabilities_js_1.resolveEffectiveMediaEntryCapabilities)({
            entry,
            source,
            providerRegistry: params.providerRegistry,
        });
        if (!caps || caps.length === 0) {
            if (source === "shared") {
                if ((0, globals_js_1.shouldLogVerbose)()) {
                    (0, globals_js_1.logVerbose)(`Skipping shared media model without capabilities: ${entry.provider ?? entry.command ?? "unknown"}`);
                }
                return false;
            }
            return true;
        }
        return caps.includes(capability);
    })
        .map(({ entry }) => entry);
}
function resolveConcurrency(cfg) {
    const configured = cfg.tools?.media?.concurrency;
    if (typeof configured === "number" && Number.isFinite(configured) && configured > 0) {
        return Math.floor(configured);
    }
    return defaults_js_1.DEFAULT_MEDIA_CONCURRENCY;
}
function resolveEntriesWithActiveFallback(params) {
    const entries = resolveModelEntries({
        cfg: params.cfg,
        capability: params.capability,
        config: params.config,
        providerRegistry: params.providerRegistry,
    });
    if (entries.length > 0) {
        return entries;
    }
    if (params.config?.enabled !== true) {
        return entries;
    }
    const activeProviderRaw = params.activeModel?.provider?.trim();
    if (!activeProviderRaw) {
        return entries;
    }
    const activeProvider = (0, provider_id_js_1.normalizeMediaProviderId)(activeProviderRaw);
    if (!activeProvider) {
        return entries;
    }
    const capabilities = params.providerRegistry.get(activeProvider)?.capabilities;
    if (!capabilities || !capabilities.includes(params.capability)) {
        return entries;
    }
    return [
        {
            type: "provider",
            provider: activeProvider,
            model: params.activeModel?.model,
        },
    ];
}
