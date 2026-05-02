"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OPENROUTER_MODELS_URL = void 0;
exports.scanOpenRouterModels = scanOpenRouterModels;
const pi_ai_1 = require("@mariozechner/pi-ai");
const typebox_1 = require("@sinclair/typebox");
const errors_js_1 = require("../infra/errors.js");
const model_param_b_js_1 = require("../shared/model-param-b.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const provider_id_js_1 = require("./provider-id.js");
const OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models";
exports.OPENROUTER_MODELS_URL = OPENROUTER_MODELS_URL;
const DEFAULT_TIMEOUT_MS = 12000;
const DEFAULT_CONCURRENCY = 3;
const BASE_IMAGE_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X3mIAAAAASUVORK5CYII=";
const TOOL_PING = {
    name: "ping",
    description: "Return OK.",
    parameters: typebox_1.Type.Object({}),
};
function normalizeCreatedAtMs(value) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
        return null;
    }
    if (value <= 0) {
        return null;
    }
    if (value > 1e12) {
        return Math.round(value);
    }
    return Math.round(value * 1000);
}
function parseModality(modality) {
    if (!modality) {
        return ["text"];
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modality);
    const parts = normalized.split(/[^a-z]+/).filter(Boolean);
    const hasImage = parts.includes("image");
    return hasImage ? ["text", "image"] : ["text"];
}
function parseNumberString(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }
    if (typeof value !== "string") {
        return null;
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return null;
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num)) {
        return null;
    }
    return num;
}
function parseOpenRouterPricing(value) {
    if (!value || typeof value !== "object") {
        return null;
    }
    const obj = value;
    const prompt = parseNumberString(obj.prompt);
    const completion = parseNumberString(obj.completion);
    const request = parseNumberString(obj.request) ?? 0;
    const image = parseNumberString(obj.image) ?? 0;
    const webSearch = parseNumberString(obj.web_search) ?? 0;
    const internalReasoning = parseNumberString(obj.internal_reasoning) ?? 0;
    if (prompt === null || completion === null) {
        return null;
    }
    return {
        prompt,
        completion,
        request,
        image,
        webSearch,
        internalReasoning,
    };
}
function isFreeOpenRouterModel(entry) {
    if (entry.id.endsWith(":free")) {
        return true;
    }
    if (!entry.pricing) {
        return false;
    }
    return entry.pricing.prompt === 0 && entry.pricing.completion === 0;
}
async function withTimeout(timeoutMs, fn) {
    const controller = new AbortController();
    const timer = setTimeout(controller.abort.bind(controller), timeoutMs);
    try {
        return await fn(controller.signal);
    }
    finally {
        clearTimeout(timer);
    }
}
async function fetchOpenRouterModels(fetchImpl) {
    const res = await fetchImpl(OPENROUTER_MODELS_URL, {
        headers: { Accept: "application/json" },
    });
    if (!res.ok) {
        throw new Error(`OpenRouter /models failed: HTTP ${res.status}`);
    }
    const payload = (await res.json());
    const entries = Array.isArray(payload.data) ? payload.data : [];
    return entries
        .map((entry) => {
        if (!entry || typeof entry !== "object") {
            return null;
        }
        const obj = entry;
        const id = (0, string_coerce_js_1.normalizeOptionalString)(obj.id) ?? "";
        if (!id) {
            return null;
        }
        const name = typeof obj.name === "string" && obj.name.trim() ? obj.name.trim() : id;
        const contextLength = typeof obj.context_length === "number" && Number.isFinite(obj.context_length)
            ? obj.context_length
            : null;
        const maxCompletionTokens = typeof obj.max_completion_tokens === "number" && Number.isFinite(obj.max_completion_tokens)
            ? obj.max_completion_tokens
            : typeof obj.max_output_tokens === "number" && Number.isFinite(obj.max_output_tokens)
                ? obj.max_output_tokens
                : null;
        const supportedParameters = Array.isArray(obj.supported_parameters)
            ? obj.supported_parameters
                .filter((value) => typeof value === "string")
                .map((value) => value.trim())
                .filter(Boolean)
            : [];
        const supportedParametersCount = supportedParameters.length;
        const supportsToolsMeta = supportedParameters.includes("tools");
        const modality = typeof obj.modality === "string" && obj.modality.trim() ? obj.modality.trim() : null;
        const inferredParamB = (0, model_param_b_js_1.inferParamBFromIdOrName)(`${id} ${name}`);
        const createdAtMs = normalizeCreatedAtMs(obj.created_at);
        const pricing = parseOpenRouterPricing(obj.pricing);
        return {
            id,
            name,
            contextLength,
            maxCompletionTokens,
            supportedParameters,
            supportedParametersCount,
            supportsToolsMeta,
            modality,
            inferredParamB,
            createdAtMs,
            pricing,
        };
    })
        .filter((entry) => Boolean(entry));
}
async function probeTool(model, apiKey, timeoutMs) {
    const context = {
        messages: [
            {
                role: "user",
                content: "Call the ping tool with {} and nothing else.",
                timestamp: Date.now(),
            },
        ],
        tools: [TOOL_PING],
    };
    const startedAt = Date.now();
    try {
        const message = await withTimeout(timeoutMs, (signal) => (0, pi_ai_1.complete)(model, context, {
            apiKey,
            maxTokens: 256,
            temperature: 0,
            toolChoice: "required",
            signal,
        }));
        const hasToolCall = message.content.some((block) => block.type === "toolCall");
        if (!hasToolCall) {
            return {
                ok: false,
                latencyMs: Date.now() - startedAt,
                error: "No tool call returned",
            };
        }
        return { ok: true, latencyMs: Date.now() - startedAt };
    }
    catch (err) {
        return {
            ok: false,
            latencyMs: Date.now() - startedAt,
            error: (0, errors_js_1.formatErrorMessage)(err),
        };
    }
}
async function probeImage(model, apiKey, timeoutMs) {
    const context = {
        messages: [
            {
                role: "user",
                content: [
                    { type: "text", text: "Reply with OK." },
                    { type: "image", data: BASE_IMAGE_PNG, mimeType: "image/png" },
                ],
                timestamp: Date.now(),
            },
        ],
    };
    const startedAt = Date.now();
    try {
        await withTimeout(timeoutMs, (signal) => (0, pi_ai_1.complete)(model, context, {
            apiKey,
            maxTokens: 16,
            temperature: 0,
            signal,
        }));
        return { ok: true, latencyMs: Date.now() - startedAt };
    }
    catch (err) {
        return {
            ok: false,
            latencyMs: Date.now() - startedAt,
            error: (0, errors_js_1.formatErrorMessage)(err),
        };
    }
}
function ensureImageInput(model) {
    if (model.input?.includes("image")) {
        return model;
    }
    return {
        ...model,
        input: Array.from(new Set([...(model.input ?? []), "image"])),
    };
}
function buildOpenRouterScanResult(params) {
    const { entry, isFree } = params;
    return {
        id: entry.id,
        name: entry.name,
        provider: "openrouter",
        modelRef: `openrouter/${entry.id}`,
        contextLength: entry.contextLength,
        maxCompletionTokens: entry.maxCompletionTokens,
        supportedParametersCount: entry.supportedParametersCount,
        supportsToolsMeta: entry.supportsToolsMeta,
        modality: entry.modality,
        inferredParamB: entry.inferredParamB,
        createdAtMs: entry.createdAtMs,
        pricing: entry.pricing,
        isFree,
        tool: params.tool,
        image: params.image,
    };
}
async function mapWithConcurrency(items, concurrency, fn, opts) {
    const limit = Math.max(1, Math.floor(concurrency));
    const results = Array.from({ length: items.length }, () => undefined);
    let nextIndex = 0;
    let completed = 0;
    const worker = async () => {
        while (true) {
            const current = nextIndex;
            nextIndex += 1;
            if (current >= items.length) {
                return;
            }
            results[current] = await fn(items[current], current);
            completed += 1;
            opts?.onProgress?.(completed, items.length);
        }
    };
    if (items.length === 0) {
        opts?.onProgress?.(0, 0);
        return results;
    }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
    return results;
}
async function scanOpenRouterModels(options = {}) {
    const fetchImpl = options.fetchImpl ?? fetch;
    const probe = options.probe ?? true;
    const apiKey = options.apiKey?.trim() || (0, pi_ai_1.getEnvApiKey)("openrouter") || "";
    if (probe && !apiKey) {
        throw new Error("Missing OpenRouter API key. Set OPENROUTER_API_KEY to run models scan.");
    }
    const timeoutMs = Math.max(1, Math.floor(options.timeoutMs ?? DEFAULT_TIMEOUT_MS));
    const concurrency = Math.max(1, Math.floor(options.concurrency ?? DEFAULT_CONCURRENCY));
    const minParamB = Math.max(0, Math.floor(options.minParamB ?? 0));
    const maxAgeDays = Math.max(0, Math.floor(options.maxAgeDays ?? 0));
    const providerFilter = (0, provider_id_js_1.normalizeProviderId)(options.providerFilter ?? "");
    const catalog = await fetchOpenRouterModels(fetchImpl);
    const now = Date.now();
    const filtered = catalog.filter((entry) => {
        if (!isFreeOpenRouterModel(entry)) {
            return false;
        }
        if (providerFilter) {
            const prefix = (0, provider_id_js_1.normalizeProviderId)(entry.id.split("/")[0] ?? "");
            if (prefix !== providerFilter) {
                return false;
            }
        }
        if (minParamB > 0) {
            const params = entry.inferredParamB ?? 0;
            if (params < minParamB) {
                return false;
            }
        }
        if (maxAgeDays > 0 && entry.createdAtMs) {
            const ageMs = now - entry.createdAtMs;
            const ageDays = ageMs / (24 * 60 * 60 * 1000);
            if (ageDays > maxAgeDays) {
                return false;
            }
        }
        return true;
    });
    const baseModel = (0, pi_ai_1.getModel)("openrouter", "openrouter/auto");
    options.onProgress?.({
        phase: "probe",
        completed: 0,
        total: filtered.length,
    });
    return mapWithConcurrency(filtered, concurrency, async (entry) => {
        const isFree = isFreeOpenRouterModel(entry);
        if (!probe) {
            return buildOpenRouterScanResult({
                entry,
                isFree,
                tool: { ok: false, latencyMs: null, skipped: true },
                image: { ok: false, latencyMs: null, skipped: true },
            });
        }
        const model = {
            ...baseModel,
            id: entry.id,
            name: entry.name || entry.id,
            contextWindow: entry.contextLength ?? baseModel.contextWindow,
            maxTokens: entry.maxCompletionTokens ?? baseModel.maxTokens,
            input: parseModality(entry.modality),
            reasoning: baseModel.reasoning,
        };
        const toolResult = await probeTool(model, apiKey, timeoutMs);
        const imageResult = model.input?.includes("image")
            ? await probeImage(ensureImageInput(model), apiKey, timeoutMs)
            : { ok: false, latencyMs: null, skipped: true };
        return buildOpenRouterScanResult({
            entry,
            isFree,
            tool: toolResult,
            image: imageResult,
        });
    }, {
        onProgress: (completed, total) => options.onProgress?.({
            phase: "probe",
            completed,
            total,
        }),
    });
}
