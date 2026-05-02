"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleOpenAiEmbeddingsHttpRequest = handleOpenAiEmbeddingsHttpRequest;
const node_buffer_1 = require("node:buffer");
const agent_scope_js_1 = require("../agents/agent-scope.js");
const memory_search_js_1 = require("../agents/memory-search.js");
const config_js_1 = require("../config/config.js");
const errors_js_1 = require("../infra/errors.js");
const logger_js_1 = require("../logger.js");
const memory_embedding_provider_runtime_js_1 = require("../plugins/memory-embedding-provider-runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const http_common_js_1 = require("./http-common.js");
const http_endpoint_helpers_js_1 = require("./http-endpoint-helpers.js");
const http_utils_js_1 = require("./http-utils.js");
const DEFAULT_EMBEDDINGS_BODY_BYTES = 5 * 1024 * 1024;
const MAX_EMBEDDING_INPUTS = 128;
const MAX_EMBEDDING_INPUT_CHARS = 8192;
const MAX_EMBEDDING_TOTAL_CHARS = 65536;
function coerceRequest(value) {
    return value && typeof value === "object" ? value : {};
}
function resolveInputTexts(input) {
    if (typeof input === "string") {
        return [input];
    }
    if (!Array.isArray(input)) {
        return null;
    }
    if (input.every((entry) => typeof entry === "string")) {
        return input;
    }
    return null;
}
function encodeEmbeddingBase64(embedding) {
    const float32 = Float32Array.from(embedding);
    return node_buffer_1.Buffer.from(float32.buffer).toString("base64");
}
function validateInputTexts(texts) {
    if (texts.length > MAX_EMBEDDING_INPUTS) {
        return `Too many inputs (max ${MAX_EMBEDDING_INPUTS}).`;
    }
    let totalChars = 0;
    for (const text of texts) {
        if (text.length > MAX_EMBEDDING_INPUT_CHARS) {
            return `Input too long (max ${MAX_EMBEDDING_INPUT_CHARS} chars).`;
        }
        totalChars += text.length;
        if (totalChars > MAX_EMBEDDING_TOTAL_CHARS) {
            return `Total input too large (max ${MAX_EMBEDDING_TOTAL_CHARS} chars).`;
        }
    }
    return undefined;
}
function resolveAutoExplicitProviders(cfg) {
    return new Set((0, memory_embedding_provider_runtime_js_1.listMemoryEmbeddingProviders)(cfg)
        .filter((adapter) => adapter.allowExplicitWhenConfiguredAuto)
        .map((adapter) => adapter.id));
}
function shouldContinueAutoSelection(adapter, err) {
    return adapter.shouldContinueAutoSelection?.(err) ?? false;
}
async function createConfiguredEmbeddingProvider(params) {
    const createWithAdapter = async (adapter) => {
        const result = await adapter.create({
            config: params.cfg,
            agentDir: params.agentDir,
            model: params.model || adapter.defaultModel || "",
            local: params.memorySearch?.local,
            remote: params.memorySearch?.remote
                ? {
                    baseUrl: params.memorySearch?.remote.baseUrl,
                    apiKey: params.memorySearch?.remote.apiKey,
                    headers: params.memorySearch?.remote.headers,
                }
                : undefined,
            outputDimensionality: params.memorySearch?.outputDimensionality,
        });
        return result.provider;
    };
    if (params.provider === "auto") {
        const adapters = (0, memory_embedding_provider_runtime_js_1.listMemoryEmbeddingProviders)(params.cfg)
            .filter((adapter) => typeof adapter.autoSelectPriority === "number")
            .toSorted((a, b) => (a.autoSelectPriority ?? Number.MAX_SAFE_INTEGER) -
            (b.autoSelectPriority ?? Number.MAX_SAFE_INTEGER));
        for (const adapter of adapters) {
            try {
                const provider = await createWithAdapter(adapter);
                if (provider) {
                    return provider;
                }
            }
            catch (err) {
                if (shouldContinueAutoSelection(adapter, err)) {
                    continue;
                }
                throw err;
            }
        }
        throw new Error("No embeddings provider available.");
    }
    const adapter = (0, memory_embedding_provider_runtime_js_1.getMemoryEmbeddingProvider)(params.provider, params.cfg);
    if (!adapter) {
        throw new Error(`Unknown memory embedding provider: ${params.provider}`);
    }
    const provider = await createWithAdapter(adapter);
    if (!provider) {
        throw new Error(`Memory embedding provider ${params.provider} is unavailable.`);
    }
    return provider;
}
function resolveEmbeddingsTarget(params) {
    const raw = params.requestModel.trim();
    const slash = raw.indexOf("/");
    if (slash === -1) {
        return { provider: params.configuredProvider, model: raw };
    }
    const provider = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw.slice(0, slash));
    const model = raw.slice(slash + 1).trim();
    if (!model) {
        return { errorMessage: "Unsupported embedding model reference." };
    }
    if (params.configuredProvider === "auto") {
        const safeAutoExplicitProviders = resolveAutoExplicitProviders(params.cfg);
        if (provider === "auto") {
            return { provider: "auto", model };
        }
        if (safeAutoExplicitProviders.has(provider)) {
            return { provider, model };
        }
        return {
            errorMessage: "This agent does not allow that embedding provider on `/v1/embeddings`.",
        };
    }
    if (provider !== params.configuredProvider) {
        return {
            errorMessage: "This agent does not allow that embedding provider on `/v1/embeddings`.",
        };
    }
    return { provider: params.configuredProvider, model };
}
async function handleOpenAiEmbeddingsHttpRequest(req, res, opts) {
    const handled = await (0, http_endpoint_helpers_js_1.handleGatewayPostJsonEndpoint)(req, res, {
        pathname: "/v1/embeddings",
        requiredOperatorMethod: "chat.send",
        resolveOperatorScopes: http_utils_js_1.resolveOpenAiCompatibleHttpOperatorScopes,
        auth: opts.auth,
        trustedProxies: opts.trustedProxies,
        allowRealIpFallback: opts.allowRealIpFallback,
        rateLimiter: opts.rateLimiter,
        maxBodyBytes: opts.maxBodyBytes ?? DEFAULT_EMBEDDINGS_BODY_BYTES,
    });
    if (handled === false) {
        return false;
    }
    if (!handled) {
        return true;
    }
    const payload = coerceRequest(handled.body);
    const requestModel = (0, string_coerce_js_1.normalizeOptionalString)(payload.model) ?? "";
    if (!requestModel) {
        (0, http_common_js_1.sendJson)(res, 400, {
            error: { message: "Missing `model`.", type: "invalid_request_error" },
        });
        return true;
    }
    const cfg = (0, config_js_1.loadConfig)();
    if (requestModel !== http_utils_js_1.OPENCLAW_MODEL_ID && !(0, http_utils_js_1.resolveAgentIdFromModel)(requestModel, cfg)) {
        (0, http_common_js_1.sendJson)(res, 400, {
            error: {
                message: "Invalid `model`. Use `openclaw` or `openclaw/<agentId>`.",
                type: "invalid_request_error",
            },
        });
        return true;
    }
    const texts = resolveInputTexts(payload.input);
    if (!texts) {
        (0, http_common_js_1.sendJson)(res, 400, {
            error: {
                message: "`input` must be a string or an array of strings.",
                type: "invalid_request_error",
            },
        });
        return true;
    }
    const inputError = validateInputTexts(texts);
    if (inputError) {
        (0, http_common_js_1.sendJson)(res, 400, {
            error: { message: inputError, type: "invalid_request_error" },
        });
        return true;
    }
    const agentId = (0, http_utils_js_1.resolveAgentIdForRequest)({ req, model: requestModel });
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(cfg, agentId);
    const memorySearch = (0, memory_search_js_1.resolveMemorySearchConfig)(cfg, agentId);
    const configuredProvider = memorySearch?.provider ?? "openai";
    const overrideModel = (0, string_coerce_js_1.normalizeOptionalString)((0, http_utils_js_1.getHeader)(req, "x-openclaw-model")) ||
        (0, string_coerce_js_1.normalizeOptionalString)(memorySearch?.model) ||
        "";
    const target = resolveEmbeddingsTarget({
        requestModel: overrideModel,
        configuredProvider,
        cfg,
    });
    if ("errorMessage" in target) {
        (0, http_common_js_1.sendJson)(res, 400, {
            error: {
                message: target.errorMessage,
                type: "invalid_request_error",
            },
        });
        return true;
    }
    try {
        const provider = await createConfiguredEmbeddingProvider({
            cfg,
            agentDir,
            provider: target.provider,
            model: target.model,
            memorySearch: memorySearch
                ? {
                    ...memorySearch,
                    outputDimensionality: typeof payload.dimensions === "number" && payload.dimensions > 0
                        ? Math.floor(payload.dimensions)
                        : memorySearch.outputDimensionality,
                }
                : undefined,
        });
        const embeddings = await provider.embedBatch(texts);
        const encodingFormat = payload.encoding_format === "base64" ? "base64" : "float";
        (0, http_common_js_1.sendJson)(res, 200, {
            object: "list",
            data: embeddings.map((embedding, index) => ({
                object: "embedding",
                index,
                embedding: encodingFormat === "base64" ? encodeEmbeddingBase64(embedding) : embedding,
            })),
            model: requestModel,
            usage: {
                prompt_tokens: 0,
                total_tokens: 0,
            },
        });
    }
    catch (err) {
        (0, logger_js_1.logWarn)(`openai-compat: embeddings request failed: ${(0, errors_js_1.formatErrorMessage)(err)}`);
        (0, http_common_js_1.sendJson)(res, 500, {
            error: {
                message: "internal error",
                type: "api_error",
            },
        });
    }
    return true;
}
