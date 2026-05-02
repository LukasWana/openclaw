"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runMediaUnderstandingFile = runMediaUnderstandingFile;
exports.describeImageFile = describeImageFile;
exports.describeImageFileWithModel = describeImageFileWithModel;
exports.describeVideoFile = describeVideoFile;
exports.transcribeAudioFile = transcribeAudioFile;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const provider_registry_js_1 = require("./provider-registry.js");
const runner_entries_js_1 = require("./runner.entries.js");
const runner_js_1 = require("./runner.js");
const KIND_BY_CAPABILITY = {
    audio: "audio.transcription",
    image: "image.description",
    video: "video.description",
};
function resolveDecisionFailureReason(decision) {
    return (0, runner_entries_js_1.normalizeDecisionReason)((0, runner_entries_js_1.findDecisionReason)(decision, "failed"));
}
function buildFileContext(params) {
    return {
        MediaPath: params.filePath,
        MediaType: params.mime,
    };
}
async function runMediaUnderstandingFile(params) {
    const ctx = buildFileContext(params);
    const attachments = (0, runner_js_1.normalizeMediaAttachments)(ctx);
    if (attachments.length === 0) {
        return { text: undefined };
    }
    const config = params.cfg.tools?.media?.[params.capability];
    if (config?.enabled === false) {
        return {
            text: undefined,
            provider: undefined,
            model: undefined,
            output: undefined,
        };
    }
    const providerRegistry = (0, runner_js_1.buildProviderRegistry)(undefined, params.cfg);
    const cache = (0, runner_js_1.createMediaAttachmentCache)(attachments, {
        localPathRoots: [node_path_1.default.dirname(params.filePath)],
    });
    try {
        const result = await (0, runner_js_1.runCapability)({
            capability: params.capability,
            cfg: params.cfg,
            ctx,
            attachments: cache,
            media: attachments,
            agentDir: params.agentDir,
            providerRegistry,
            config,
            activeModel: params.activeModel,
        });
        if (result.outputs.length === 0 && result.decision.outcome === "failed") {
            throw new Error(resolveDecisionFailureReason(result.decision) ??
                `${params.capability} understanding failed`);
        }
        const output = result.outputs.find((entry) => entry.kind === KIND_BY_CAPABILITY[params.capability]);
        const text = output?.text?.trim();
        return {
            text: text || undefined,
            provider: output?.provider,
            model: output?.model,
            output,
        };
    }
    finally {
        await cache.cleanup();
    }
}
async function describeImageFile(params) {
    return await runMediaUnderstandingFile({ ...params, capability: "image" });
}
async function describeImageFileWithModel(params) {
    const timeoutMs = params.timeoutMs ?? 30000;
    const providerRegistry = (0, runner_js_1.buildProviderRegistry)(undefined, params.cfg);
    const provider = providerRegistry.get((0, provider_registry_js_1.normalizeMediaProviderId)(params.provider));
    if (!provider?.describeImage) {
        throw new Error(`Provider does not support image analysis: ${params.provider}`);
    }
    const buffer = await promises_1.default.readFile(params.filePath);
    return await provider.describeImage({
        buffer,
        fileName: node_path_1.default.basename(params.filePath),
        mime: params.mime,
        provider: params.provider,
        model: params.model,
        prompt: params.prompt,
        maxTokens: params.maxTokens,
        timeoutMs,
        cfg: params.cfg,
        agentDir: params.agentDir ?? "",
    });
}
async function describeVideoFile(params) {
    return await runMediaUnderstandingFile({ ...params, capability: "video" });
}
async function transcribeAudioFile(params) {
    const cfg = params.language || params.prompt
        ? {
            ...params.cfg,
            tools: {
                ...params.cfg.tools,
                media: {
                    ...params.cfg.tools?.media,
                    audio: {
                        ...params.cfg.tools?.media?.audio,
                        ...(params.language ? { _requestLanguageOverride: params.language } : {}),
                        ...(params.prompt ? { _requestPromptOverride: params.prompt } : {}),
                        ...(params.language ? { language: params.language } : {}),
                        ...(params.prompt ? { prompt: params.prompt } : {}),
                    },
                },
            },
        }
        : params.cfg;
    const result = await runMediaUnderstandingFile({ ...params, cfg, capability: "audio" });
    return { text: result.text };
}
