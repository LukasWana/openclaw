"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildModelDecision = buildModelDecision;
exports.formatDecisionSummary = formatDecisionSummary;
exports.findDecisionReason = findDecisionReason;
exports.normalizeDecisionReason = normalizeDecisionReason;
exports.summarizeDecisionReason = summarizeDecisionReason;
exports.runProviderEntry = runProviderEntry;
exports.runCliEntry = runCliEntry;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const api_key_rotation_js_1 = require("../agents/api-key-rotation.js");
const model_auth_js_1 = require("../agents/model-auth.js");
const provider_request_config_js_1 = require("../agents/provider-request-config.js");
const templating_js_1 = require("../auto-reply/templating.js");
const globals_js_1 = require("../globals.js");
const proxy_fetch_js_1 = require("../infra/net/proxy-fetch.js");
const tmp_openclaw_dir_js_1 = require("../infra/tmp-openclaw-dir.js");
const ffmpeg_exec_js_1 = require("../media/ffmpeg-exec.js");
const exec_js_1 = require("../process/exec.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const defaults_js_1 = require("./defaults.js");
const errors_js_1 = require("./errors.js");
const fs_js_1 = require("./fs.js");
const image_runtime_js_1 = require("./image-runtime.js");
const output_extract_js_1 = require("./output-extract.js");
const provider_registry_js_1 = require("./provider-registry.js");
const resolve_js_1 = require("./resolve.js");
const video_js_1 = require("./video.js");
function sanitizeProviderHeaders(headers) {
    if (!headers) {
        return undefined;
    }
    const next = {};
    for (const [key, value] of Object.entries(headers)) {
        if (typeof value !== "string") {
            continue;
        }
        // Intentionally preserve marker-shaped values here. This path handles
        // explicit config/runtime provider headers, where literal values may
        // legitimately match marker patterns; discovered models.json entries are
        // sanitized separately in the model registry path.
        next[key] = value;
    }
    return Object.keys(next).length > 0 ? next : undefined;
}
function trimOutput(text, maxChars) {
    const trimmed = text.trim();
    if (!maxChars || trimmed.length <= maxChars) {
        return trimmed;
    }
    return trimmed.slice(0, maxChars).trim();
}
function extractSherpaOnnxText(raw) {
    const tryParse = (value) => {
        const trimmed = value.trim();
        if (!trimmed) {
            return null;
        }
        const head = trimmed[0];
        if (head !== "{" && head !== '"') {
            return null;
        }
        try {
            const parsed = JSON.parse(trimmed);
            if (typeof parsed === "string") {
                return tryParse(parsed);
            }
            if (parsed && typeof parsed === "object") {
                const text = parsed.text;
                if (typeof text === "string" && text.trim()) {
                    return text.trim();
                }
            }
        }
        catch { }
        return null;
    };
    const direct = tryParse(raw);
    if (direct) {
        return direct;
    }
    const lines = raw
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i -= 1) {
        const parsed = tryParse(lines[i] ?? "");
        if (parsed) {
            return parsed;
        }
    }
    return null;
}
function commandBase(command) {
    return node_path_1.default.parse(command).name;
}
function findArgValue(args, keys) {
    for (let i = 0; i < args.length; i += 1) {
        if (keys.includes(args[i] ?? "")) {
            const value = args[i + 1];
            if (value) {
                return value;
            }
        }
    }
    return undefined;
}
function hasArg(args, keys) {
    return args.some((arg) => keys.includes(arg));
}
function resolveWhisperOutputPath(args, mediaPath) {
    const outputDir = findArgValue(args, ["--output_dir", "-o"]);
    const outputFormat = findArgValue(args, ["--output_format"]);
    if (!outputDir || !outputFormat) {
        return null;
    }
    const formats = outputFormat.split(",").map((value) => value.trim());
    if (!formats.includes("txt")) {
        return null;
    }
    const base = node_path_1.default.parse(mediaPath).name;
    return node_path_1.default.join(outputDir, `${base}.txt`);
}
function resolveWhisperCppOutputPath(args) {
    if (!hasArg(args, ["-otxt", "--output-txt"])) {
        return null;
    }
    const outputBase = findArgValue(args, ["-of", "--output-file"]);
    if (!outputBase) {
        return null;
    }
    return `${outputBase}.txt`;
}
function resolveParakeetOutputPath(args, mediaPath) {
    const outputDir = findArgValue(args, ["--output-dir"]);
    const outputFormat = findArgValue(args, ["--output-format"]);
    if (!outputDir) {
        return null;
    }
    if (outputFormat && outputFormat !== "txt") {
        return null;
    }
    const base = node_path_1.default.parse(mediaPath).name;
    return node_path_1.default.join(outputDir, `${base}.txt`);
}
async function resolveCliOutput(params) {
    const commandId = commandBase(params.command);
    const fileOutput = commandId === "whisper-cli"
        ? resolveWhisperCppOutputPath(params.args)
        : commandId === "whisper"
            ? resolveWhisperOutputPath(params.args, params.mediaPath)
            : commandId === "parakeet-mlx"
                ? resolveParakeetOutputPath(params.args, params.mediaPath)
                : null;
    if (fileOutput && (await (0, fs_js_1.fileExists)(fileOutput))) {
        try {
            const content = await promises_1.default.readFile(fileOutput, "utf8");
            if (content.trim()) {
                return content.trim();
            }
        }
        catch { }
    }
    if (commandId === "gemini") {
        const response = (0, output_extract_js_1.extractGeminiResponse)(params.stdout);
        if (response) {
            return response;
        }
    }
    if (commandId === "sherpa-onnx-offline") {
        const response = extractSherpaOnnxText(params.stdout);
        if (response) {
            return response;
        }
    }
    return params.stdout.trim();
}
async function resolveCliMediaPath(params) {
    const commandId = commandBase(params.command);
    if (params.capability !== "audio" || commandId !== "whisper-cli") {
        return params.mediaPath;
    }
    const ext = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.extname(params.mediaPath));
    if (ext === ".wav") {
        return params.mediaPath;
    }
    const wavPath = node_path_1.default.join(params.outputDir, `${node_path_1.default.parse(params.mediaPath).name}.wav`);
    await (0, ffmpeg_exec_js_1.runFfmpeg)([
        "-y",
        "-i",
        params.mediaPath,
        "-ac",
        "1",
        "-ar",
        "16000",
        "-c:a",
        "pcm_s16le",
        wavPath,
    ]);
    return wavPath;
}
function normalizeProviderQuery(options) {
    if (!options) {
        return undefined;
    }
    const query = {};
    for (const [key, value] of Object.entries(options)) {
        if (value === undefined) {
            continue;
        }
        query[key] = value;
    }
    return Object.keys(query).length > 0 ? query : undefined;
}
function buildDeepgramCompatQuery(options) {
    if (!options) {
        return undefined;
    }
    const query = {};
    if (typeof options.detectLanguage === "boolean") {
        query.detect_language = options.detectLanguage;
    }
    if (typeof options.punctuate === "boolean") {
        query.punctuate = options.punctuate;
    }
    if (typeof options.smartFormat === "boolean") {
        query.smart_format = options.smartFormat;
    }
    return Object.keys(query).length > 0 ? query : undefined;
}
function normalizeDeepgramQueryKeys(query) {
    const normalized = { ...query };
    if ("detectLanguage" in normalized) {
        normalized.detect_language = normalized.detectLanguage;
        delete normalized.detectLanguage;
    }
    if ("smartFormat" in normalized) {
        normalized.smart_format = normalized.smartFormat;
        delete normalized.smartFormat;
    }
    return normalized;
}
function resolveProviderQuery(params) {
    const { providerId, config, entry } = params;
    const mergedOptions = normalizeProviderQuery({
        ...config?.providerOptions?.[providerId],
        ...entry.providerOptions?.[providerId],
    });
    if (providerId !== "deepgram") {
        return mergedOptions;
    }
    const query = normalizeDeepgramQueryKeys(mergedOptions ?? {});
    const compat = buildDeepgramCompatQuery({ ...config?.deepgram, ...entry.deepgram });
    for (const [key, value] of Object.entries(compat ?? {})) {
        if (query[key] === undefined) {
            query[key] = value;
        }
    }
    return Object.keys(query).length > 0 ? query : undefined;
}
function buildModelDecision(params) {
    if (params.entryType === "cli") {
        const command = params.entry.command?.trim();
        return {
            type: "cli",
            provider: command ?? "cli",
            model: params.entry.model ?? command,
            outcome: params.outcome,
            reason: params.reason,
        };
    }
    const providerIdRaw = params.entry.provider?.trim();
    const providerId = providerIdRaw ? (0, provider_registry_js_1.normalizeMediaProviderId)(providerIdRaw) : undefined;
    return {
        type: "provider",
        provider: providerId ?? providerIdRaw,
        model: params.entry.model,
        outcome: params.outcome,
        reason: params.reason,
    };
}
function resolveEntryRunOptions(params) {
    const { capability, entry, cfg } = params;
    const maxBytes = (0, resolve_js_1.resolveMaxBytes)({ capability, entry, cfg, config: params.config });
    const maxChars = (0, resolve_js_1.resolveMaxChars)({ capability, entry, cfg, config: params.config });
    const timeoutMs = (0, resolve_js_1.resolveTimeoutMs)(entry.timeoutSeconds ??
        params.config?.timeoutSeconds ??
        cfg.tools?.media?.[capability]?.timeoutSeconds, defaults_js_1.DEFAULT_TIMEOUT_SECONDS[capability]);
    const prompt = (0, resolve_js_1.resolvePrompt)(capability, entry.prompt ?? params.config?.prompt ?? cfg.tools?.media?.[capability]?.prompt, maxChars);
    return { maxBytes, maxChars, timeoutMs, prompt };
}
function resolveAudioRequestOverrides(config) {
    const overrides = (config ?? {});
    return {
        prompt: overrides._requestPromptOverride,
        language: overrides._requestLanguageOverride,
    };
}
async function resolveProviderExecutionAuth(params) {
    const auth = await (0, model_auth_js_1.resolveApiKeyForProvider)({
        provider: params.providerId,
        cfg: params.cfg,
        profileId: params.entry.profile,
        preferredProfile: params.entry.preferredProfile,
        agentDir: params.agentDir,
    });
    return {
        apiKeys: (0, api_key_rotation_js_1.collectProviderApiKeysForExecution)({
            provider: params.providerId,
            primaryApiKey: (0, model_auth_js_1.requireApiKey)(auth, params.providerId),
        }),
        providerConfig: params.cfg.models?.providers?.[params.providerId],
    };
}
async function resolveProviderExecutionContext(params) {
    const { apiKeys, providerConfig } = await resolveProviderExecutionAuth({
        providerId: params.providerId,
        cfg: params.cfg,
        entry: params.entry,
        agentDir: params.agentDir,
    });
    const baseUrl = params.entry.baseUrl ?? params.config?.baseUrl ?? providerConfig?.baseUrl;
    const mergedHeaders = {
        ...sanitizeProviderHeaders(providerConfig?.headers),
        ...sanitizeProviderHeaders(params.config?.headers),
        ...sanitizeProviderHeaders(params.entry.headers),
    };
    const headers = Object.keys(mergedHeaders).length > 0 ? mergedHeaders : undefined;
    const request = (0, provider_request_config_js_1.mergeModelProviderRequestOverrides)((0, provider_request_config_js_1.sanitizeConfiguredModelProviderRequest)(providerConfig?.request), (0, provider_request_config_js_1.sanitizeConfiguredProviderRequest)(params.config?.request), (0, provider_request_config_js_1.sanitizeConfiguredProviderRequest)(params.entry.request));
    return { apiKeys, baseUrl, headers, request };
}
function formatDecisionSummary(decision) {
    const attachments = Array.isArray(decision.attachments) ? decision.attachments : [];
    const total = attachments.length;
    const success = attachments.filter((entry) => entry?.chosen?.outcome === "success").length;
    const chosen = attachments.find((entry) => entry?.chosen)?.chosen;
    const provider = typeof chosen?.provider === "string" ? chosen.provider.trim() : undefined;
    const model = typeof chosen?.model === "string" ? chosen.model.trim() : undefined;
    const modelLabel = provider ? (model ? `${provider}/${model}` : provider) : undefined;
    const reason = findDecisionReason(decision, decision.outcome === "failed" ? "failed" : undefined);
    const shortReason = summarizeDecisionReason(reason);
    const countLabel = total > 0 ? ` (${success}/${total})` : "";
    const viaLabel = modelLabel ? ` via ${modelLabel}` : "";
    const reasonLabel = shortReason ? ` reason=${shortReason}` : "";
    return `${decision.capability}: ${decision.outcome}${countLabel}${viaLabel}${reasonLabel}`;
}
function findDecisionReason(decision, outcome) {
    const attachments = Array.isArray(decision.attachments) ? decision.attachments : [];
    for (const attachment of attachments) {
        const attempts = Array.isArray(attachment?.attempts) ? attachment.attempts : [];
        for (const attempt of attempts) {
            if (outcome && attempt.outcome !== outcome) {
                continue;
            }
            if (typeof attempt.reason !== "string" || attempt.reason.trim().length === 0) {
                continue;
            }
            return attempt.reason;
        }
    }
    return undefined;
}
function normalizeDecisionReason(reason) {
    const trimmed = typeof reason === "string" ? reason.trim() : "";
    if (!trimmed) {
        return undefined;
    }
    const normalized = trimmed.replace(/^Error:\s*/i, "").trim();
    return normalized || undefined;
}
function summarizeDecisionReason(reason) {
    const normalized = normalizeDecisionReason(reason);
    if (!normalized) {
        return undefined;
    }
    return normalized.split(":")[0]?.trim() || undefined;
}
function assertMinAudioSize(params) {
    if (params.size >= defaults_js_1.MIN_AUDIO_FILE_BYTES) {
        return;
    }
    throw new errors_js_1.MediaUnderstandingSkipError("tooSmall", `Audio attachment ${params.attachmentIndex + 1} is too small (${params.size} bytes, minimum ${defaults_js_1.MIN_AUDIO_FILE_BYTES})`);
}
async function runProviderEntry(params) {
    const { entry, capability, cfg } = params;
    const providerIdRaw = entry.provider?.trim();
    if (!providerIdRaw) {
        throw new Error(`Provider entry missing provider for ${capability}`);
    }
    const providerId = (0, provider_registry_js_1.normalizeMediaProviderId)(providerIdRaw);
    const { maxBytes, maxChars, timeoutMs, prompt } = resolveEntryRunOptions({
        capability,
        entry,
        cfg,
        config: params.config,
    });
    if (capability === "image") {
        if (!params.agentDir) {
            throw new Error("Image understanding requires agentDir");
        }
        const modelId = entry.model?.trim();
        if (!modelId) {
            throw new Error("Image understanding requires model id");
        }
        const media = await params.cache.getBuffer({
            attachmentIndex: params.attachmentIndex,
            maxBytes,
            timeoutMs,
        });
        const provider = (0, provider_registry_js_1.getMediaUnderstandingProvider)(providerId, params.providerRegistry);
        const imageInput = {
            buffer: media.buffer,
            fileName: media.fileName,
            mime: media.mime,
            model: modelId,
            provider: providerId,
            prompt,
            timeoutMs,
            profile: entry.profile,
            preferredProfile: entry.preferredProfile,
            agentDir: params.agentDir,
            cfg: params.cfg,
        };
        const describeImage = provider?.describeImage ?? image_runtime_js_1.describeImageWithModel;
        const result = await describeImage(imageInput);
        return {
            kind: "image.description",
            attachmentIndex: params.attachmentIndex,
            text: trimOutput(result.text, maxChars),
            provider: providerId,
            model: result.model ?? modelId,
        };
    }
    const provider = (0, provider_registry_js_1.getMediaUnderstandingProvider)(providerId, params.providerRegistry);
    if (!provider) {
        throw new Error(`Media provider not available: ${providerId}`);
    }
    // Resolve proxy-aware fetch from env vars (HTTPS_PROXY, HTTP_PROXY, etc.)
    // so provider HTTP calls are routed through the proxy when configured.
    const fetchFn = (0, proxy_fetch_js_1.resolveProxyFetchFromEnv)();
    if (capability === "audio") {
        if (!provider.transcribeAudio) {
            throw new Error(`Audio transcription provider "${providerId}" not available.`);
        }
        const transcribeAudio = provider.transcribeAudio;
        const requestOverrides = resolveAudioRequestOverrides(params.config);
        const media = await params.cache.getBuffer({
            attachmentIndex: params.attachmentIndex,
            maxBytes,
            timeoutMs,
        });
        assertMinAudioSize({ size: media.size, attachmentIndex: params.attachmentIndex });
        const { apiKeys, baseUrl, headers, request } = await resolveProviderExecutionContext({
            providerId,
            cfg,
            entry,
            config: params.config,
            agentDir: params.agentDir,
        });
        const providerQuery = resolveProviderQuery({
            providerId,
            config: params.config,
            entry,
        });
        const model = entry.model?.trim() ||
            (0, defaults_js_1.resolveDefaultMediaModel)({
                cfg,
                providerId,
                capability: "audio",
            }) ||
            entry.model;
        const result = await (0, api_key_rotation_js_1.executeWithApiKeyRotation)({
            provider: providerId,
            apiKeys,
            execute: async (apiKey) => transcribeAudio({
                buffer: media.buffer,
                fileName: media.fileName,
                mime: media.mime,
                apiKey,
                baseUrl,
                headers,
                request,
                model,
                language: requestOverrides.language ??
                    entry.language ??
                    params.config?.language ??
                    cfg.tools?.media?.audio?.language,
                prompt: requestOverrides.prompt ?? prompt,
                query: providerQuery,
                timeoutMs,
                fetchFn,
            }),
        });
        return {
            kind: "audio.transcription",
            attachmentIndex: params.attachmentIndex,
            text: trimOutput(result.text, maxChars),
            provider: providerId,
            model: result.model ?? model,
        };
    }
    if (!provider.describeVideo) {
        throw new Error(`Video understanding provider "${providerId}" not available.`);
    }
    const describeVideo = provider.describeVideo;
    const media = await params.cache.getBuffer({
        attachmentIndex: params.attachmentIndex,
        maxBytes,
        timeoutMs,
    });
    const estimatedBase64Bytes = (0, video_js_1.estimateBase64Size)(media.size);
    const maxBase64Bytes = (0, video_js_1.resolveVideoMaxBase64Bytes)(maxBytes);
    if (estimatedBase64Bytes > maxBase64Bytes) {
        throw new errors_js_1.MediaUnderstandingSkipError("maxBytes", `Video attachment ${params.attachmentIndex + 1} base64 payload ${estimatedBase64Bytes} exceeds ${maxBase64Bytes}`);
    }
    const { apiKeys, baseUrl, headers, request } = await resolveProviderExecutionContext({
        providerId,
        cfg,
        entry,
        config: params.config,
        agentDir: params.agentDir,
    });
    const result = await (0, api_key_rotation_js_1.executeWithApiKeyRotation)({
        provider: providerId,
        apiKeys,
        execute: (apiKey) => describeVideo({
            buffer: media.buffer,
            fileName: media.fileName,
            mime: media.mime,
            apiKey,
            baseUrl,
            headers,
            request,
            model: entry.model,
            prompt,
            timeoutMs,
            fetchFn,
        }),
    });
    return {
        kind: "video.description",
        attachmentIndex: params.attachmentIndex,
        text: trimOutput(result.text, maxChars),
        provider: providerId,
        model: result.model ?? entry.model,
    };
}
async function runCliEntry(params) {
    const { entry, capability, cfg, ctx } = params;
    const command = entry.command?.trim();
    const args = entry.args ?? [];
    if (!command) {
        throw new Error(`CLI entry missing command for ${capability}`);
    }
    const requestOverrides = resolveAudioRequestOverrides(params.config);
    const { maxBytes, maxChars, timeoutMs, prompt } = resolveEntryRunOptions({
        capability,
        entry,
        cfg,
        config: params.config,
    });
    const pathResult = await params.cache.getPath({
        attachmentIndex: params.attachmentIndex,
        maxBytes,
        timeoutMs,
    });
    if (capability === "audio") {
        const stat = await promises_1.default.stat(pathResult.path);
        assertMinAudioSize({ size: stat.size, attachmentIndex: params.attachmentIndex });
    }
    const outputDir = await promises_1.default.mkdtemp(node_path_1.default.join((0, tmp_openclaw_dir_js_1.resolvePreferredOpenClawTmpDir)(), "openclaw-media-cli-"));
    const mediaPath = await resolveCliMediaPath({
        capability,
        command,
        mediaPath: pathResult.path,
        outputDir,
    });
    const outputBase = node_path_1.default.join(outputDir, node_path_1.default.parse(mediaPath).name);
    const templCtx = {
        ...ctx,
        MediaPath: mediaPath,
        MediaDir: node_path_1.default.dirname(mediaPath),
        OutputDir: outputDir,
        OutputBase: outputBase,
        Prompt: requestOverrides.prompt ?? prompt,
        ...(requestOverrides.language ? { Language: requestOverrides.language } : {}),
        MaxChars: maxChars,
    };
    const argv = [command, ...args].map((part, index) => index === 0 ? part : (0, templating_js_1.applyTemplate)(part, templCtx));
    try {
        if ((0, globals_js_1.shouldLogVerbose)()) {
            (0, globals_js_1.logVerbose)(`Media understanding via CLI: ${argv.join(" ")}`);
        }
        const { stdout } = await (0, exec_js_1.runExec)(argv[0], argv.slice(1), {
            timeoutMs,
            maxBuffer: defaults_js_1.CLI_OUTPUT_MAX_BUFFER,
        });
        const resolved = await resolveCliOutput({
            command,
            args: argv.slice(1),
            stdout,
            mediaPath,
        });
        const text = trimOutput(resolved, maxChars);
        if (!text) {
            return null;
        }
        return {
            kind: capability === "audio" ? "audio.transcription" : `${capability}.description`,
            attachmentIndex: params.attachmentIndex,
            text,
            provider: "cli",
            model: command,
        };
    }
    finally {
        await promises_1.default.rm(outputDir, { recursive: true, force: true }).catch(() => { });
    }
}
