"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.transcribeOpenAiCompatibleAudio = transcribeOpenAiCompatibleAudio;
const node_path_1 = __importDefault(require("node:path"));
const shared_js_1 = require("./shared.js");
function resolveModel(model, fallback) {
    const trimmed = model?.trim();
    return trimmed || fallback;
}
function resolveUploadFileName(fileName, mime) {
    const trimmed = fileName?.trim();
    const baseName = trimmed ? node_path_1.default.basename(trimmed) : "audio";
    const lowerMime = mime?.trim().toLowerCase();
    if (/\.aac$/i.test(baseName)) {
        return `${baseName.slice(0, -4) || "audio"}.m4a`;
    }
    if (!node_path_1.default.extname(baseName) && lowerMime === "audio/aac") {
        return `${baseName || "audio"}.m4a`;
    }
    return baseName;
}
async function transcribeOpenAiCompatibleAudio(params) {
    const fetchFn = params.fetchFn ?? fetch;
    const { baseUrl, allowPrivateNetwork, headers, dispatcherPolicy } = (0, shared_js_1.resolveProviderHttpRequestConfig)({
        baseUrl: params.baseUrl,
        defaultBaseUrl: params.defaultBaseUrl,
        headers: params.headers,
        request: params.request,
        defaultHeaders: {
            authorization: `Bearer ${params.apiKey}`,
        },
        provider: params.provider,
        api: "openai-audio-transcriptions",
        capability: "audio",
        transport: "media-understanding",
    });
    const url = `${baseUrl}/audio/transcriptions`;
    const model = resolveModel(params.model, params.defaultModel);
    const form = new FormData();
    const fileName = resolveUploadFileName(params.fileName, params.mime);
    const bytes = new Uint8Array(params.buffer);
    const blob = new Blob([bytes], {
        type: params.mime ?? "application/octet-stream",
    });
    form.append("file", blob, fileName);
    form.append("model", model);
    if (params.language?.trim()) {
        form.append("language", params.language.trim());
    }
    if (params.prompt?.trim()) {
        form.append("prompt", params.prompt.trim());
    }
    const { response: res, release } = await (0, shared_js_1.postTranscriptionRequest)({
        url,
        headers,
        body: form,
        timeoutMs: params.timeoutMs,
        fetchFn,
        pinDns: false,
        allowPrivateNetwork,
        dispatcherPolicy,
    });
    try {
        await (0, shared_js_1.assertOkOrThrowHttpError)(res, "Audio transcription failed");
        const payload = (await res.json());
        const text = (0, shared_js_1.requireTranscriptionText)(payload.text, "Audio transcription response missing text");
        return { text, model };
    }
    finally {
        await release();
    }
}
