"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.talkHandlers = void 0;
const config_js_1 = require("../../config/config.js");
const redact_snapshot_js_1 = require("../../config/redact-snapshot.js");
const talk_js_1 = require("../../config/talk.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const provider_registry_js_1 = require("../../tts/provider-registry.js");
const tts_js_1 = require("../../tts/tts.js");
const operator_scopes_js_1 = require("../operator-scopes.js");
const index_js_1 = require("../protocol/index.js");
const ws_log_js_1 = require("../ws-log.js");
const record_shared_js_1 = require("./record-shared.js");
function canReadTalkSecrets(client) {
    const scopes = Array.isArray(client?.connect?.scopes) ? client.connect.scopes : [];
    return scopes.includes(operator_scopes_js_1.ADMIN_SCOPE) || scopes.includes(operator_scopes_js_1.TALK_SECRETS_SCOPE);
}
function asStringRecord(value) {
    const record = (0, record_shared_js_1.asRecord)(value);
    if (!record) {
        return undefined;
    }
    const next = {};
    for (const [key, entryValue] of Object.entries(record)) {
        if (typeof entryValue === "string") {
            next[key] = entryValue;
        }
    }
    return Object.keys(next).length > 0 ? next : undefined;
}
function normalizeAliasKey(value) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value);
}
function resolveTalkVoiceId(providerConfig, requested) {
    if (!requested) {
        return undefined;
    }
    const aliases = asStringRecord(providerConfig.voiceAliases);
    if (!aliases) {
        return requested;
    }
    const normalizedRequested = normalizeAliasKey(requested);
    for (const [alias, voiceId] of Object.entries(aliases)) {
        if (normalizeAliasKey(alias) === normalizedRequested) {
            return voiceId;
        }
    }
    return requested;
}
function buildTalkTtsConfig(config) {
    const resolved = (0, talk_js_1.resolveActiveTalkProviderConfig)(config.talk);
    const provider = (0, provider_registry_js_1.canonicalizeSpeechProviderId)(resolved?.provider, config);
    if (!resolved || !provider) {
        return {
            error: "talk.speak unavailable: talk provider not configured",
            reason: "talk_unconfigured",
        };
    }
    const speechProvider = (0, provider_registry_js_1.getSpeechProvider)(provider, config);
    if (!speechProvider) {
        return {
            error: `talk.speak unavailable: speech provider "${provider}" does not support Talk mode`,
            reason: "talk_provider_unsupported",
        };
    }
    const baseTts = config.messages?.tts ?? {};
    const providerConfig = resolved.config;
    const resolvedProviderConfig = speechProvider.resolveTalkConfig?.({
        cfg: config,
        baseTtsConfig: baseTts,
        talkProviderConfig: providerConfig,
        timeoutMs: baseTts.timeoutMs ?? 30000,
    }) ?? providerConfig;
    const talkTts = {
        ...baseTts,
        auto: "always",
        provider,
        providers: {
            ...((0, record_shared_js_1.asRecord)(baseTts.providers) ?? {}),
            [provider]: resolvedProviderConfig,
        },
    };
    return {
        provider,
        providerConfig,
        cfg: {
            ...config,
            messages: {
                ...config.messages,
                tts: talkTts,
            },
        },
    };
}
function isFallbackEligibleTalkReason(reason) {
    return (reason === "talk_unconfigured" ||
        reason === "talk_provider_unsupported" ||
        reason === "method_unavailable");
}
function talkSpeakError(reason, message) {
    const details = {
        reason,
        fallbackEligible: isFallbackEligibleTalkReason(reason),
    };
    return (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, message, { details });
}
function resolveTalkSpeed(params) {
    if (typeof params.speed === "number") {
        return params.speed;
    }
    if (typeof params.rateWpm !== "number" || params.rateWpm <= 0) {
        return undefined;
    }
    const resolved = params.rateWpm / 175;
    if (resolved <= 0.5 || resolved >= 2.0) {
        return undefined;
    }
    return resolved;
}
function buildTalkSpeakOverrides(provider, providerConfig, config, params) {
    const speechProvider = (0, provider_registry_js_1.getSpeechProvider)(provider, config);
    if (!speechProvider?.resolveTalkOverrides) {
        return { provider };
    }
    const resolvedSpeed = resolveTalkSpeed(params);
    const resolvedVoiceId = resolveTalkVoiceId(providerConfig, (0, string_coerce_js_1.normalizeOptionalString)(params.voiceId));
    const providerOverrides = speechProvider.resolveTalkOverrides({
        talkProviderConfig: providerConfig,
        params: {
            ...params,
            ...(resolvedVoiceId == null ? {} : { voiceId: resolvedVoiceId }),
            ...(resolvedSpeed == null ? {} : { speed: resolvedSpeed }),
        },
    });
    if (!providerOverrides || Object.keys(providerOverrides).length === 0) {
        return { provider };
    }
    return {
        provider,
        providerOverrides: {
            [provider]: providerOverrides,
        },
    };
}
function inferMimeType(outputFormat, fileExtension) {
    const normalizedOutput = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(outputFormat);
    const normalizedExtension = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(fileExtension);
    if (normalizedOutput === "mp3" ||
        normalizedOutput?.startsWith("mp3_") ||
        normalizedOutput?.endsWith("-mp3") ||
        normalizedExtension === ".mp3") {
        return "audio/mpeg";
    }
    if (normalizedOutput === "opus" ||
        normalizedOutput?.startsWith("opus_") ||
        normalizedExtension === ".opus" ||
        normalizedExtension === ".ogg") {
        return "audio/ogg";
    }
    if (normalizedOutput?.endsWith("-wav") || normalizedExtension === ".wav") {
        return "audio/wav";
    }
    if (normalizedOutput?.endsWith("-webm") || normalizedExtension === ".webm") {
        return "audio/webm";
    }
    return undefined;
}
function resolveTalkResponseFromConfig(params) {
    const normalizedTalk = (0, talk_js_1.normalizeTalkSection)(params.sourceConfig.talk);
    if (!normalizedTalk) {
        return undefined;
    }
    const payload = (0, talk_js_1.buildTalkConfigResponse)(normalizedTalk);
    if (!payload) {
        return undefined;
    }
    if (params.includeSecrets) {
        return payload;
    }
    const sourceResolved = (0, talk_js_1.resolveActiveTalkProviderConfig)(normalizedTalk);
    const runtimeResolved = (0, talk_js_1.resolveActiveTalkProviderConfig)(params.runtimeConfig.talk);
    const activeProviderId = sourceResolved?.provider ?? runtimeResolved?.provider;
    const provider = (0, provider_registry_js_1.canonicalizeSpeechProviderId)(activeProviderId, params.runtimeConfig);
    if (!provider) {
        return payload;
    }
    const speechProvider = (0, provider_registry_js_1.getSpeechProvider)(provider, params.runtimeConfig);
    const sourceBaseTts = (0, record_shared_js_1.asRecord)(params.sourceConfig.messages?.tts) ?? {};
    const runtimeBaseTts = (0, record_shared_js_1.asRecord)(params.runtimeConfig.messages?.tts) ?? {};
    const talkProviderConfig = sourceResolved?.config ?? runtimeResolved?.config ?? {};
    const resolvedConfig = speechProvider?.resolveTalkConfig?.({
        cfg: params.runtimeConfig,
        baseTtsConfig: Object.keys(sourceBaseTts).length > 0 ? sourceBaseTts : runtimeBaseTts,
        talkProviderConfig,
        timeoutMs: typeof sourceBaseTts.timeoutMs === "number"
            ? sourceBaseTts.timeoutMs
            : typeof runtimeBaseTts.timeoutMs === "number"
                ? runtimeBaseTts.timeoutMs
                : 30000,
    }) ?? talkProviderConfig;
    return {
        ...payload,
        provider,
        resolved: {
            provider,
            config: resolvedConfig,
        },
    };
}
exports.talkHandlers = {
    "talk.config": async ({ params, respond, client }) => {
        if (!(0, index_js_1.validateTalkConfigParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid talk.config params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateTalkConfigParams.errors)}`));
            return;
        }
        const includeSecrets = Boolean(params.includeSecrets);
        if (includeSecrets && !canReadTalkSecrets(client)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `missing scope: ${operator_scopes_js_1.TALK_SECRETS_SCOPE}`));
            return;
        }
        const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
        const runtimeConfig = (0, config_js_1.loadConfig)();
        const configPayload = {};
        const talk = resolveTalkResponseFromConfig({
            includeSecrets,
            sourceConfig: snapshot.config,
            runtimeConfig,
        });
        if (talk) {
            configPayload.talk = includeSecrets ? talk : (0, redact_snapshot_js_1.redactConfigObject)(talk);
        }
        const sessionMainKey = snapshot.config.session?.mainKey;
        if (typeof sessionMainKey === "string") {
            configPayload.session = { mainKey: sessionMainKey };
        }
        const seamColor = snapshot.config.ui?.seamColor;
        if (typeof seamColor === "string") {
            configPayload.ui = { seamColor };
        }
        respond(true, { config: configPayload }, undefined);
    },
    "talk.speak": async ({ params, respond }) => {
        if (!(0, index_js_1.validateTalkSpeakParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid talk.speak params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateTalkSpeakParams.errors)}`));
            return;
        }
        const typedParams = params;
        const text = (0, string_coerce_js_1.normalizeOptionalString)(typedParams.text);
        if (!text) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "talk.speak requires text"));
            return;
        }
        if (typedParams.speed == null &&
            typedParams.rateWpm != null &&
            resolveTalkSpeed(typedParams) == null) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid talk.speak params: rateWpm must resolve to speed between 0.5 and 2.0`));
            return;
        }
        try {
            const runtimeConfig = (0, config_js_1.loadConfig)();
            const setup = buildTalkTtsConfig(runtimeConfig);
            if ("error" in setup) {
                respond(false, undefined, talkSpeakError(setup.reason, setup.error));
                return;
            }
            const overrides = buildTalkSpeakOverrides(setup.provider, setup.providerConfig, runtimeConfig, typedParams);
            const result = await (0, tts_js_1.synthesizeSpeech)({
                text,
                cfg: setup.cfg,
                overrides,
                disableFallback: true,
            });
            if (!result.success || !result.audioBuffer) {
                respond(false, undefined, talkSpeakError("synthesis_failed", result.error ?? "talk synthesis failed"));
                return;
            }
            if ((result.provider ?? setup.provider).trim().length === 0) {
                respond(false, undefined, talkSpeakError("invalid_audio_result", "talk synthesis returned empty provider"));
                return;
            }
            if (result.audioBuffer.length === 0) {
                respond(false, undefined, talkSpeakError("invalid_audio_result", "talk synthesis returned empty audio"));
                return;
            }
            respond(true, {
                audioBase64: result.audioBuffer.toString("base64"),
                provider: result.provider ?? setup.provider,
                outputFormat: result.outputFormat,
                voiceCompatible: result.voiceCompatible,
                mimeType: inferMimeType(result.outputFormat, result.fileExtension),
                fileExtension: result.fileExtension,
            }, undefined);
        }
        catch (err) {
            respond(false, undefined, talkSpeakError("synthesis_failed", (0, ws_log_js_1.formatForLog)(err)));
        }
    },
    "talk.mode": ({ params, respond, context, client, isWebchatConnect }) => {
        if (client && isWebchatConnect(client.connect) && !context.hasConnectedMobileNode()) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, "talk disabled: no connected iOS/Android nodes"));
            return;
        }
        if (!(0, index_js_1.validateTalkModeParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid talk.mode params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateTalkModeParams.errors)}`));
            return;
        }
        const payload = {
            enabled: params.enabled,
            phase: params.phase ?? null,
            ts: Date.now(),
        };
        context.broadcast("talk.mode", payload, { dropIfSlow: true });
        respond(true, payload, undefined);
    },
};
