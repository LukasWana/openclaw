"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OPENCODE_GO_DEFAULT_MODEL_REF = exports.OLLAMA_DEFAULT_BASE_URL = exports.GOOGLE_GEMINI_DEFAULT_MODEL = exports.OPENAI_DEFAULT_EMBEDDING_MODEL = exports.OPENAI_DEFAULT_AUDIO_TRANSCRIPTION_MODEL = exports.OPENAI_DEFAULT_TTS_VOICE = exports.OPENAI_DEFAULT_TTS_MODEL = exports.OPENAI_DEFAULT_IMAGE_MODEL = exports.OPENAI_CODEX_DEFAULT_MODEL = exports.OPENAI_DEFAULT_MODEL = exports.OPENCODE_ZEN_DEFAULT_MODEL = exports.applyOpencodeZenModelDefault = void 0;
exports.applyGoogleGeminiModelDefault = applyGoogleGeminiModelDefault;
exports.applyOpenAIProviderConfig = applyOpenAIProviderConfig;
exports.applyOpenAIConfig = applyOpenAIConfig;
exports.applyOpencodeGoModelDefault = applyOpencodeGoModelDefault;
var opencode_js_1 = require("../plugin-sdk/opencode.js");
Object.defineProperty(exports, "applyOpencodeZenModelDefault", { enumerable: true, get: function () { return opencode_js_1.applyOpencodeZenModelDefault; } });
Object.defineProperty(exports, "OPENCODE_ZEN_DEFAULT_MODEL", { enumerable: true, get: function () { return opencode_js_1.OPENCODE_ZEN_DEFAULT_MODEL; } });
const provider_model_allowlist_js_1 = require("./provider-model-allowlist.js");
const provider_model_primary_js_1 = require("./provider-model-primary.js");
exports.OPENAI_DEFAULT_MODEL = "openai/gpt-5.4";
exports.OPENAI_CODEX_DEFAULT_MODEL = "openai-codex/gpt-5.4";
exports.OPENAI_DEFAULT_IMAGE_MODEL = "gpt-image-1";
exports.OPENAI_DEFAULT_TTS_MODEL = "gpt-4o-mini-tts";
exports.OPENAI_DEFAULT_TTS_VOICE = "alloy";
exports.OPENAI_DEFAULT_AUDIO_TRANSCRIPTION_MODEL = "gpt-4o-transcribe";
exports.OPENAI_DEFAULT_EMBEDDING_MODEL = "text-embedding-3-small";
exports.GOOGLE_GEMINI_DEFAULT_MODEL = "google/gemini-3.1-pro-preview";
exports.OLLAMA_DEFAULT_BASE_URL = "http://127.0.0.1:11434";
exports.OPENCODE_GO_DEFAULT_MODEL_REF = "opencode-go/kimi-k2.5";
function applyGoogleGeminiModelDefault(cfg) {
    return (0, provider_model_primary_js_1.applyAgentDefaultPrimaryModel)({ cfg, model: exports.GOOGLE_GEMINI_DEFAULT_MODEL });
}
function applyOpenAIProviderConfig(cfg) {
    const next = (0, provider_model_allowlist_js_1.ensureModelAllowlistEntry)({
        cfg,
        modelRef: exports.OPENAI_DEFAULT_MODEL,
    });
    const models = { ...next.agents?.defaults?.models };
    models[exports.OPENAI_DEFAULT_MODEL] = {
        ...models[exports.OPENAI_DEFAULT_MODEL],
        alias: models[exports.OPENAI_DEFAULT_MODEL]?.alias ?? "GPT",
    };
    return {
        ...next,
        agents: {
            ...next.agents,
            defaults: {
                ...next.agents?.defaults,
                models,
            },
        },
    };
}
function applyOpenAIConfig(cfg) {
    const next = applyOpenAIProviderConfig(cfg);
    return {
        ...next,
        agents: {
            ...next.agents,
            defaults: {
                ...next.agents?.defaults,
                model: next.agents?.defaults?.model && typeof next.agents.defaults.model === "object"
                    ? {
                        ...next.agents.defaults.model,
                        primary: exports.OPENAI_DEFAULT_MODEL,
                    }
                    : { primary: exports.OPENAI_DEFAULT_MODEL },
            },
        },
    };
}
function applyOpencodeGoModelDefault(cfg) {
    return (0, provider_model_primary_js_1.applyAgentDefaultPrimaryModel)({ cfg, model: exports.OPENCODE_GO_DEFAULT_MODEL_REF });
}
