"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listRuntimeImageGenerationProviders = listRuntimeImageGenerationProviders;
exports.generateImage = generateImage;
const failover_error_js_1 = require("../agents/failover-error.js");
const errors_js_1 = require("../infra/errors.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const runtime_shared_js_1 = require("../media-generation/runtime-shared.js");
const model_ref_js_1 = require("./model-ref.js");
const normalization_js_1 = require("./normalization.js");
const provider_registry_js_1 = require("./provider-registry.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("image-generation");
function buildNoImageGenerationModelConfiguredMessage(cfg) {
    return (0, runtime_shared_js_1.buildNoCapabilityModelConfiguredMessage)({
        capabilityLabel: "image-generation",
        modelConfigKey: "imageGenerationModel",
        providers: (0, provider_registry_js_1.listImageGenerationProviders)(cfg),
    });
}
function listRuntimeImageGenerationProviders(params) {
    return (0, provider_registry_js_1.listImageGenerationProviders)(params?.config);
}
async function generateImage(params) {
    const candidates = (0, runtime_shared_js_1.resolveCapabilityModelCandidates)({
        cfg: params.cfg,
        modelConfig: params.cfg.agents?.defaults?.imageGenerationModel,
        modelOverride: params.modelOverride,
        parseModelRef: model_ref_js_1.parseImageGenerationModelRef,
        agentDir: params.agentDir,
        listProviders: provider_registry_js_1.listImageGenerationProviders,
    });
    if (candidates.length === 0) {
        throw new Error(buildNoImageGenerationModelConfiguredMessage(params.cfg));
    }
    const attempts = [];
    let lastError;
    for (const candidate of candidates) {
        const provider = (0, provider_registry_js_1.getImageGenerationProvider)(candidate.provider, params.cfg);
        if (!provider) {
            const error = `No image-generation provider registered for ${candidate.provider}`;
            attempts.push({
                provider: candidate.provider,
                model: candidate.model,
                error,
            });
            lastError = new Error(error);
            continue;
        }
        try {
            const sanitized = (0, normalization_js_1.resolveImageGenerationOverrides)({
                provider,
                size: params.size,
                aspectRatio: params.aspectRatio,
                resolution: params.resolution,
                inputImages: params.inputImages,
            });
            const result = await provider.generateImage({
                provider: candidate.provider,
                model: candidate.model,
                prompt: params.prompt,
                cfg: params.cfg,
                agentDir: params.agentDir,
                authStore: params.authStore,
                count: params.count,
                size: sanitized.size,
                aspectRatio: sanitized.aspectRatio,
                resolution: sanitized.resolution,
                inputImages: params.inputImages,
            });
            if (!Array.isArray(result.images) || result.images.length === 0) {
                throw new Error("Image generation provider returned no images.");
            }
            return {
                images: result.images,
                provider: candidate.provider,
                model: result.model ?? candidate.model,
                attempts,
                normalization: sanitized.normalization,
                metadata: {
                    ...result.metadata,
                    ...(0, runtime_shared_js_1.buildMediaGenerationNormalizationMetadata)({
                        normalization: sanitized.normalization,
                        requestedSizeForDerivedAspectRatio: params.size,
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
            log.debug(`image-generation candidate failed: ${candidate.provider}/${candidate.model}`);
        }
    }
    return (0, runtime_shared_js_1.throwCapabilityGenerationFailure)({
        capabilityLabel: "image generation",
        attempts,
        lastError,
    });
}
