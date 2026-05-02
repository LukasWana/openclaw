"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePdfModelConfigForTool = resolvePdfModelConfigForTool;
const bundled_defaults_js_1 = require("../../media-understanding/bundled-defaults.js");
const image_tool_helpers_js_1 = require("./image-tool.helpers.js");
const model_config_helpers_js_1 = require("./model-config.helpers.js");
const pdf_tool_helpers_js_1 = require("./pdf-tool.helpers.js");
function resolveBundledImageCandidateRefs(params) {
    return (0, bundled_defaults_js_1.resolveBundledAutoMediaKeyProviders)("image")
        .filter((providerId) => !params.filter || params.filter(providerId))
        .filter((providerId) => (0, model_config_helpers_js_1.hasAuthForProvider)({ provider: providerId, agentDir: params.agentDir }))
        .map((providerId) => {
        const modelId = (0, image_tool_helpers_js_1.resolveProviderVisionModelFromConfig)({
            cfg: params.cfg,
            provider: providerId,
        })?.split("/")[1] ??
            (0, bundled_defaults_js_1.resolveBundledDefaultMediaModel)({
                providerId,
                capability: "image",
            });
        return modelId ? `${providerId}/${modelId}` : null;
    })
        .filter((value) => Boolean(value));
}
function resolvePdfModelConfigForTool(params) {
    const explicitPdf = (0, pdf_tool_helpers_js_1.coercePdfModelConfig)(params.cfg);
    if (explicitPdf.primary?.trim() || (explicitPdf.fallbacks?.length ?? 0) > 0) {
        return explicitPdf;
    }
    const explicitImage = (0, image_tool_helpers_js_1.coerceImageModelConfig)(params.cfg);
    if (explicitImage.primary?.trim() || (explicitImage.fallbacks?.length ?? 0) > 0) {
        return explicitImage;
    }
    const primary = (0, model_config_helpers_js_1.resolveDefaultModelRef)(params.cfg);
    const googleOk = (0, model_config_helpers_js_1.hasAuthForProvider)({ provider: "google", agentDir: params.agentDir });
    const fallbacks = [];
    const addFallback = (ref) => {
        const trimmed = ref.trim();
        if (trimmed && !fallbacks.includes(trimmed)) {
            fallbacks.push(trimmed);
        }
    };
    let preferred = null;
    const providerOk = (0, model_config_helpers_js_1.hasAuthForProvider)({ provider: primary.provider, agentDir: params.agentDir });
    const providerVision = (0, image_tool_helpers_js_1.resolveProviderVisionModelFromConfig)({
        cfg: params.cfg,
        provider: primary.provider,
    });
    const providerDefault = providerVision?.split("/")[1] ??
        (0, bundled_defaults_js_1.resolveBundledDefaultMediaModel)({
            providerId: primary.provider,
            capability: "image",
        });
    const primarySupportsNativePdf = (0, bundled_defaults_js_1.bundledProviderSupportsNativePdfDocument)(primary.provider);
    const nativePdfCandidates = resolveBundledImageCandidateRefs({
        cfg: params.cfg,
        agentDir: params.agentDir,
        filter: bundled_defaults_js_1.bundledProviderSupportsNativePdfDocument,
    });
    const genericImageCandidates = resolveBundledImageCandidateRefs({
        cfg: params.cfg,
        agentDir: params.agentDir,
    });
    if (params.cfg?.models?.providers && typeof params.cfg.models.providers === "object") {
        for (const [providerKey, providerCfg] of Object.entries(params.cfg.models.providers)) {
            const providerId = providerKey.trim();
            if (!providerId || !(0, model_config_helpers_js_1.hasAuthForProvider)({ provider: providerId, agentDir: params.agentDir })) {
                continue;
            }
            const models = providerCfg?.models ?? [];
            const modelId = models
                .find((model) => Boolean(model?.id?.trim()) &&
                Array.isArray(model?.input) &&
                model.input.includes("image"))
                ?.id?.trim();
            if (!modelId) {
                continue;
            }
            const ref = `${providerId}/${modelId}`;
            if (!genericImageCandidates.includes(ref)) {
                genericImageCandidates.push(ref);
            }
        }
    }
    if (primary.provider === "google" && googleOk && providerVision && primarySupportsNativePdf) {
        preferred = providerVision;
    }
    else if (providerOk && primarySupportsNativePdf && (providerVision || providerDefault)) {
        preferred = providerVision ?? `${primary.provider}/${providerDefault}`;
    }
    else {
        preferred = nativePdfCandidates[0] ?? genericImageCandidates[0] ?? null;
    }
    if (preferred?.trim()) {
        for (const candidate of [...nativePdfCandidates, ...genericImageCandidates]) {
            if (candidate !== preferred) {
                addFallback(candidate);
            }
        }
        const pruned = fallbacks.filter((ref) => ref !== preferred);
        return { primary: preferred, ...(pruned.length > 0 ? { fallbacks: pruned } : {}) };
    }
    return null;
}
