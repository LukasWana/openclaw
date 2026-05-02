"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ttsHandlers = void 0;
const config_js_1 = require("../../config/config.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const provider_registry_js_1 = require("../../tts/provider-registry.js");
const tts_js_1 = require("../../tts/tts.js");
const index_js_1 = require("../protocol/index.js");
const ws_log_js_1 = require("../ws-log.js");
exports.ttsHandlers = {
    "tts.status": async ({ respond }) => {
        try {
            const cfg = (0, config_js_1.loadConfig)();
            const config = (0, tts_js_1.resolveTtsConfig)(cfg);
            const prefsPath = (0, tts_js_1.resolveTtsPrefsPath)(config);
            const provider = (0, tts_js_1.getTtsProvider)(config, prefsPath);
            const autoMode = (0, tts_js_1.resolveTtsAutoMode)({ config, prefsPath });
            const fallbackProviders = (0, tts_js_1.resolveTtsProviderOrder)(provider, cfg)
                .slice(1)
                .filter((candidate) => (0, tts_js_1.isTtsProviderConfigured)(config, candidate, cfg));
            const providerStates = (0, provider_registry_js_1.listSpeechProviders)(cfg).map((candidate) => ({
                id: candidate.id,
                label: candidate.label,
                configured: candidate.isConfigured({
                    cfg,
                    providerConfig: (0, tts_js_1.getResolvedSpeechProviderConfig)(config, candidate.id, cfg),
                    timeoutMs: config.timeoutMs,
                }),
            }));
            respond(true, {
                enabled: (0, tts_js_1.isTtsEnabled)(config, prefsPath),
                auto: autoMode,
                provider,
                fallbackProvider: fallbackProviders[0] ?? null,
                fallbackProviders,
                prefsPath,
                providerStates,
            });
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, (0, ws_log_js_1.formatForLog)(err)));
        }
    },
    "tts.enable": async ({ respond }) => {
        try {
            const cfg = (0, config_js_1.loadConfig)();
            const config = (0, tts_js_1.resolveTtsConfig)(cfg);
            const prefsPath = (0, tts_js_1.resolveTtsPrefsPath)(config);
            (0, tts_js_1.setTtsEnabled)(prefsPath, true);
            respond(true, { enabled: true });
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, (0, ws_log_js_1.formatForLog)(err)));
        }
    },
    "tts.disable": async ({ respond }) => {
        try {
            const cfg = (0, config_js_1.loadConfig)();
            const config = (0, tts_js_1.resolveTtsConfig)(cfg);
            const prefsPath = (0, tts_js_1.resolveTtsPrefsPath)(config);
            (0, tts_js_1.setTtsEnabled)(prefsPath, false);
            respond(true, { enabled: false });
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, (0, ws_log_js_1.formatForLog)(err)));
        }
    },
    "tts.convert": async ({ params, respond }) => {
        const text = (0, string_coerce_js_1.normalizeOptionalString)(params.text) ?? "";
        if (!text) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "tts.convert requires text"));
            return;
        }
        try {
            const cfg = (0, config_js_1.loadConfig)();
            const channel = (0, string_coerce_js_1.normalizeOptionalString)(params.channel);
            const providerRaw = (0, string_coerce_js_1.normalizeOptionalString)(params.provider);
            const modelId = (0, string_coerce_js_1.normalizeOptionalString)(params.modelId);
            const voiceId = (0, string_coerce_js_1.normalizeOptionalString)(params.voiceId);
            let overrides;
            try {
                overrides = (0, tts_js_1.resolveExplicitTtsOverrides)({
                    cfg,
                    provider: providerRaw,
                    modelId,
                    voiceId,
                });
            }
            catch (err) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, (0, ws_log_js_1.formatForLog)(err)));
                return;
            }
            const result = await (0, tts_js_1.textToSpeech)({
                text,
                cfg,
                channel,
                overrides,
                disableFallback: Boolean(overrides.provider || modelId || voiceId),
            });
            if (result.success && result.audioPath) {
                respond(true, {
                    audioPath: result.audioPath,
                    provider: result.provider,
                    outputFormat: result.outputFormat,
                    voiceCompatible: result.voiceCompatible,
                });
                return;
            }
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, result.error ?? "TTS conversion failed"));
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, (0, ws_log_js_1.formatForLog)(err)));
        }
    },
    "tts.setProvider": async ({ params, respond }) => {
        const cfg = (0, config_js_1.loadConfig)();
        const provider = (0, provider_registry_js_1.canonicalizeSpeechProviderId)((0, string_coerce_js_1.normalizeOptionalString)(params.provider) ?? "", cfg);
        if (!provider || !(0, provider_registry_js_1.getSpeechProvider)(provider, cfg)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "Invalid provider. Use a registered TTS provider id."));
            return;
        }
        try {
            const config = (0, tts_js_1.resolveTtsConfig)(cfg);
            const prefsPath = (0, tts_js_1.resolveTtsPrefsPath)(config);
            (0, tts_js_1.setTtsProvider)(prefsPath, provider);
            respond(true, { provider });
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, (0, ws_log_js_1.formatForLog)(err)));
        }
    },
    "tts.providers": async ({ respond }) => {
        try {
            const cfg = (0, config_js_1.loadConfig)();
            const config = (0, tts_js_1.resolveTtsConfig)(cfg);
            const prefsPath = (0, tts_js_1.resolveTtsPrefsPath)(config);
            respond(true, {
                providers: (0, provider_registry_js_1.listSpeechProviders)(cfg).map((provider) => ({
                    id: provider.id,
                    name: provider.label,
                    configured: provider.isConfigured({
                        cfg,
                        providerConfig: (0, tts_js_1.getResolvedSpeechProviderConfig)(config, provider.id, cfg),
                        timeoutMs: config.timeoutMs,
                    }),
                    models: [...(provider.models ?? [])],
                    voices: [...(provider.voices ?? [])],
                })),
                active: (0, tts_js_1.getTtsProvider)(config, prefsPath),
            });
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, (0, ws_log_js_1.formatForLog)(err)));
        }
    },
};
