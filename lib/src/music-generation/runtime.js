"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listRuntimeMusicGenerationProviders = listRuntimeMusicGenerationProviders;
exports.generateMusic = generateMusic;
const failover_error_js_1 = require("../agents/failover-error.js");
const errors_js_1 = require("../infra/errors.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const runtime_shared_js_1 = require("../media-generation/runtime-shared.js");
const model_ref_js_1 = require("./model-ref.js");
const normalization_js_1 = require("./normalization.js");
const provider_registry_js_1 = require("./provider-registry.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("music-generation");
function listRuntimeMusicGenerationProviders(params) {
    return (0, provider_registry_js_1.listMusicGenerationProviders)(params?.config);
}
async function generateMusic(params) {
    const candidates = (0, runtime_shared_js_1.resolveCapabilityModelCandidates)({
        cfg: params.cfg,
        modelConfig: params.cfg.agents?.defaults?.musicGenerationModel,
        modelOverride: params.modelOverride,
        parseModelRef: model_ref_js_1.parseMusicGenerationModelRef,
        agentDir: params.agentDir,
        listProviders: provider_registry_js_1.listMusicGenerationProviders,
    });
    if (candidates.length === 0) {
        throw new Error((0, runtime_shared_js_1.buildNoCapabilityModelConfiguredMessage)({
            capabilityLabel: "music-generation",
            modelConfigKey: "musicGenerationModel",
            providers: (0, provider_registry_js_1.listMusicGenerationProviders)(params.cfg),
            fallbackSampleRef: "google/lyria-3-clip-preview",
        }));
    }
    const attempts = [];
    let lastError;
    for (const candidate of candidates) {
        const provider = (0, provider_registry_js_1.getMusicGenerationProvider)(candidate.provider, params.cfg);
        if (!provider) {
            const error = `No music-generation provider registered for ${candidate.provider}`;
            attempts.push({
                provider: candidate.provider,
                model: candidate.model,
                error,
            });
            lastError = new Error(error);
            continue;
        }
        try {
            const sanitized = (0, normalization_js_1.resolveMusicGenerationOverrides)({
                provider,
                model: candidate.model,
                lyrics: params.lyrics,
                instrumental: params.instrumental,
                durationSeconds: params.durationSeconds,
                format: params.format,
                inputImages: params.inputImages,
            });
            const result = await provider.generateMusic({
                provider: candidate.provider,
                model: candidate.model,
                prompt: params.prompt,
                cfg: params.cfg,
                agentDir: params.agentDir,
                authStore: params.authStore,
                lyrics: sanitized.lyrics,
                instrumental: sanitized.instrumental,
                durationSeconds: sanitized.durationSeconds,
                format: sanitized.format,
                inputImages: params.inputImages,
            });
            if (!Array.isArray(result.tracks) || result.tracks.length === 0) {
                throw new Error("Music generation provider returned no tracks.");
            }
            return {
                tracks: result.tracks,
                provider: candidate.provider,
                model: result.model ?? candidate.model,
                attempts,
                lyrics: result.lyrics,
                normalization: sanitized.normalization,
                metadata: {
                    ...result.metadata,
                    ...(0, runtime_shared_js_1.buildMediaGenerationNormalizationMetadata)({
                        normalization: sanitized.normalization,
                    }),
                },
                ignoredOverrides: sanitized.ignoredOverrides,
            };
        }
        catch (err) {
            lastError = err;
            const described = (0, failover_error_js_1.isFailoverError)(err) ? (0, failover_error_js_1.describeFailoverError)(err) : undefined;
            attempts.push({
                provider: candidate.provider,
                model: candidate.model,
                error: described?.message ?? (0, errors_js_1.formatErrorMessage)(err),
                reason: described?.reason,
                status: described?.status,
                code: described?.code,
            });
            log.debug(`music-generation candidate failed: ${candidate.provider}/${candidate.model}`);
        }
    }
    return (0, runtime_shared_js_1.throwCapabilityGenerationFailure)({
        capabilityLabel: "music generation",
        attempts,
        lastError,
    });
}
