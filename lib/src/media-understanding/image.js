"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.describeImagesWithModel = describeImagesWithModel;
exports.describeImageWithModel = describeImageWithModel;
const pi_ai_1 = require("@mariozechner/pi-ai");
const minimax_vlm_js_1 = require("../agents/minimax-vlm.js");
const model_auth_js_1 = require("../agents/model-auth.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const models_config_js_1 = require("../agents/models-config.js");
const image_tool_helpers_js_1 = require("../agents/tools/image-tool.helpers.js");
let piModelDiscoveryRuntimePromise = null;
function loadPiModelDiscoveryRuntime() {
    piModelDiscoveryRuntimePromise ?? (piModelDiscoveryRuntimePromise = Promise.resolve().then(() => __importStar(require("../agents/pi-model-discovery-runtime.js"))));
    return piModelDiscoveryRuntimePromise;
}
function resolveImageToolMaxTokens(modelMaxTokens, requestedMaxTokens = 4096) {
    if (typeof modelMaxTokens !== "number" ||
        !Number.isFinite(modelMaxTokens) ||
        modelMaxTokens <= 0) {
        return requestedMaxTokens;
    }
    return Math.min(requestedMaxTokens, modelMaxTokens);
}
async function resolveImageRuntime(params) {
    await (0, models_config_js_1.ensureOpenClawModelsJson)(params.cfg, params.agentDir);
    const { discoverAuthStorage, discoverModels } = await loadPiModelDiscoveryRuntime();
    const authStorage = discoverAuthStorage(params.agentDir);
    const modelRegistry = discoverModels(authStorage, params.agentDir);
    const resolvedRef = (0, model_selection_js_1.normalizeModelRef)(params.provider, params.model);
    const model = modelRegistry.find(resolvedRef.provider, resolvedRef.model);
    if (!model) {
        throw new Error(`Unknown model: ${resolvedRef.provider}/${resolvedRef.model}`);
    }
    if (!model.input?.includes("image")) {
        throw new Error(`Model does not support images: ${params.provider}/${params.model}`);
    }
    const apiKeyInfo = await (0, model_auth_js_1.getApiKeyForModel)({
        model,
        cfg: params.cfg,
        agentDir: params.agentDir,
        profileId: params.profile,
        preferredProfile: params.preferredProfile,
    });
    const apiKey = (0, model_auth_js_1.requireApiKey)(apiKeyInfo, model.provider);
    authStorage.setRuntimeApiKey(model.provider, apiKey);
    return { apiKey, model };
}
function buildImageContext(prompt, images) {
    return {
        systemPrompt: prompt,
        messages: [
            {
                role: "user",
                content: images.map((image) => ({
                    type: "image",
                    data: image.buffer.toString("base64"),
                    mimeType: image.mime ?? "image/jpeg",
                })),
                timestamp: Date.now(),
            },
        ],
    };
}
async function describeImagesWithMinimax(params) {
    const responses = [];
    for (const [index, image] of params.images.entries()) {
        const prompt = params.images.length > 1
            ? `${params.prompt}\n\nDescribe image ${index + 1} of ${params.images.length} independently.`
            : params.prompt;
        const text = await (0, minimax_vlm_js_1.minimaxUnderstandImage)({
            apiKey: params.apiKey,
            prompt,
            imageDataUrl: `data:${image.mime ?? "image/jpeg"};base64,${image.buffer.toString("base64")}`,
            modelBaseUrl: params.modelBaseUrl,
        });
        responses.push(params.images.length > 1 ? `Image ${index + 1}:\n${text.trim()}` : text.trim());
    }
    return {
        text: responses.join("\n\n").trim(),
        model: params.modelId,
    };
}
function isUnknownModelError(err) {
    return err instanceof Error && /^Unknown model:/i.test(err.message);
}
function resolveConfiguredProviderBaseUrl(cfg, provider) {
    const direct = cfg.models?.providers?.[provider];
    if (typeof direct?.baseUrl === "string" && direct.baseUrl.trim()) {
        return direct.baseUrl.trim();
    }
    return undefined;
}
async function resolveMinimaxVlmFallbackRuntime(params) {
    const auth = await (0, model_auth_js_1.resolveApiKeyForProvider)({
        provider: params.provider,
        cfg: params.cfg,
        profileId: params.profile,
        preferredProfile: params.preferredProfile,
        agentDir: params.agentDir,
    });
    return {
        apiKey: (0, model_auth_js_1.requireApiKey)(auth, params.provider),
        modelBaseUrl: resolveConfiguredProviderBaseUrl(params.cfg, params.provider),
    };
}
async function describeImagesWithModel(params) {
    const prompt = params.prompt ?? "Describe the image.";
    let apiKey;
    let model;
    try {
        const resolved = await resolveImageRuntime(params);
        apiKey = resolved.apiKey;
        model = resolved.model;
    }
    catch (err) {
        if (!(0, minimax_vlm_js_1.isMinimaxVlmModel)(params.provider, params.model) || !isUnknownModelError(err)) {
            throw err;
        }
        const fallback = await resolveMinimaxVlmFallbackRuntime(params);
        return await describeImagesWithMinimax({
            apiKey: fallback.apiKey,
            modelId: params.model,
            modelBaseUrl: fallback.modelBaseUrl,
            prompt,
            images: params.images,
        });
    }
    if ((0, minimax_vlm_js_1.isMinimaxVlmModel)(model.provider, model.id)) {
        return await describeImagesWithMinimax({
            apiKey,
            modelId: model.id,
            modelBaseUrl: model.baseUrl,
            prompt,
            images: params.images,
        });
    }
    const context = buildImageContext(prompt, params.images);
    const controller = new AbortController();
    const timeout = typeof params.timeoutMs === "number" &&
        Number.isFinite(params.timeoutMs) &&
        params.timeoutMs > 0
        ? setTimeout(() => controller.abort(), params.timeoutMs)
        : undefined;
    const message = await (0, pi_ai_1.complete)(model, context, {
        apiKey,
        maxTokens: resolveImageToolMaxTokens(model.maxTokens, params.maxTokens ?? 512),
        signal: controller.signal,
    }).finally(() => {
        clearTimeout(timeout);
    });
    const text = (0, image_tool_helpers_js_1.coerceImageAssistantText)({
        message,
        provider: model.provider,
        model: model.id,
    });
    return { text, model: model.id };
}
async function describeImageWithModel(params) {
    return await describeImagesWithModel({
        images: [
            {
                buffer: params.buffer,
                fileName: params.fileName,
                mime: params.mime,
            },
        ],
        model: params.model,
        provider: params.provider,
        prompt: params.prompt,
        maxTokens: params.maxTokens,
        timeoutMs: params.timeoutMs,
        profile: params.profile,
        preferredProfile: params.preferredProfile,
        agentDir: params.agentDir,
        cfg: params.cfg,
    });
}
