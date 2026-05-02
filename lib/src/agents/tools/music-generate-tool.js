"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMusicGenerationModelConfigForTool = resolveMusicGenerationModelConfigForTool;
exports.createMusicGenerateTool = createMusicGenerateTool;
const typebox_1 = require("@sinclair/typebox");
const config_js_1 = require("../../config/config.js");
const errors_js_1 = require("../../infra/errors.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const configured_max_bytes_js_1 = require("../../media/configured-max-bytes.js");
const store_js_1 = require("../../media/store.js");
const web_media_js_1 = require("../../media/web-media.js");
const capabilities_js_1 = require("../../music-generation/capabilities.js");
const model_ref_js_1 = require("../../music-generation/model-ref.js");
const runtime_js_1 = require("../../music-generation/runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const common_js_1 = require("./common.js");
const image_tool_helpers_js_1 = require("./image-tool.helpers.js");
const media_tool_shared_js_1 = require("./media-tool-shared.js");
const music_generate_background_js_1 = require("./music-generate-background.js");
const music_generate_tool_actions_js_1 = require("./music-generate-tool.actions.js");
const tool_runtime_helpers_js_1 = require("./tool-runtime.helpers.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("agents/tools/music-generate");
const MAX_INPUT_IMAGES = 10;
const SUPPORTED_OUTPUT_FORMATS = new Set(["mp3", "wav"]);
const MusicGenerateToolSchema = typebox_1.Type.Object({
    action: typebox_1.Type.Optional(typebox_1.Type.String({
        description: 'Optional action: "generate" (default), "status" to inspect the active session task, or "list" to inspect available providers/models.',
    })),
    prompt: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Music generation prompt." })),
    lyrics: typebox_1.Type.Optional(typebox_1.Type.String({
        description: "Optional lyrics to guide sung output when the provider supports it.",
    })),
    instrumental: typebox_1.Type.Optional(typebox_1.Type.Boolean({
        description: "Optional toggle for instrumental-only output when the provider supports it.",
    })),
    image: typebox_1.Type.Optional(typebox_1.Type.String({
        description: "Optional single reference image path or URL.",
    })),
    images: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String(), {
        description: `Optional reference images (up to ${MAX_INPUT_IMAGES}).`,
    })),
    model: typebox_1.Type.Optional(typebox_1.Type.String({
        description: "Optional provider/model override, e.g. google/lyria-3-pro-preview.",
    })),
    durationSeconds: typebox_1.Type.Optional(typebox_1.Type.Number({
        description: "Optional target duration in seconds when the provider supports duration hints.",
        minimum: 1,
    })),
    format: typebox_1.Type.Optional(typebox_1.Type.String({
        description: 'Optional output format hint: "mp3" or "wav" when the provider supports it.',
    })),
    filename: typebox_1.Type.Optional(typebox_1.Type.String({
        description: "Optional output filename hint. OpenClaw preserves the basename and saves under its managed media directory.",
    })),
});
function resolveMusicGenerationModelConfigForTool(params) {
    return (0, media_tool_shared_js_1.resolveCapabilityModelConfigForTool)({
        cfg: params.cfg,
        agentDir: params.agentDir,
        modelConfig: params.cfg?.agents?.defaults?.musicGenerationModel,
        providers: (0, runtime_js_1.listRuntimeMusicGenerationProviders)({ config: params.cfg }),
    });
}
function resolveSelectedMusicGenerationProvider(params) {
    return (0, media_tool_shared_js_1.resolveSelectedCapabilityProvider)({
        providers: (0, runtime_js_1.listRuntimeMusicGenerationProviders)({ config: params.config }),
        modelConfig: params.musicGenerationModelConfig,
        modelOverride: params.modelOverride,
        parseModelRef: model_ref_js_1.parseMusicGenerationModelRef,
    });
}
function resolveAction(args) {
    return (0, media_tool_shared_js_1.resolveGenerateAction)({
        args,
        allowed: ["generate", "status", "list"],
        defaultAction: "generate",
    });
}
function normalizeOutputFormat(raw) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!normalized) {
        return undefined;
    }
    if (SUPPORTED_OUTPUT_FORMATS.has(normalized)) {
        return normalized;
    }
    throw new common_js_1.ToolInputError('format must be one of "mp3" or "wav"');
}
function normalizeReferenceImageInputs(args) {
    return (0, media_tool_shared_js_1.normalizeMediaReferenceInputs)({
        args,
        singularKey: "image",
        pluralKey: "images",
        maxCount: MAX_INPUT_IMAGES,
        label: "reference images",
    });
}
function validateMusicGenerationCapabilities(params) {
    const provider = params.provider;
    if (!provider) {
        return;
    }
    const { capabilities: caps } = (0, capabilities_js_1.resolveMusicGenerationModeCapabilities)({
        provider,
        inputImageCount: params.inputImageCount,
    });
    if (params.inputImageCount > 0) {
        if (!caps) {
            throw new common_js_1.ToolInputError(`${provider.id} does not support reference-image edit inputs.`);
        }
        if ("enabled" in caps && !caps.enabled) {
            throw new common_js_1.ToolInputError(`${provider.id} does not support reference-image edit inputs.`);
        }
        const maxInputImages = ("maxInputImages" in caps ? caps.maxInputImages : undefined) ?? MAX_INPUT_IMAGES;
        if (params.inputImageCount > maxInputImages) {
            throw new common_js_1.ToolInputError(`${provider.id} supports at most ${maxInputImages} reference image${maxInputImages === 1 ? "" : "s"}.`);
        }
    }
    if (!caps) {
        return;
    }
}
function defaultScheduleMusicGenerateBackgroundWork(work) {
    queueMicrotask(() => {
        void work().catch((error) => {
            log.error("Detached music generation job crashed", {
                error,
            });
        });
    });
}
async function loadReferenceImages(params) {
    const loaded = [];
    for (const rawInput of params.inputs) {
        const trimmed = rawInput.trim();
        const inputRaw = trimmed.startsWith("@") ? trimmed.slice(1).trim() : trimmed;
        if (!inputRaw) {
            throw new common_js_1.ToolInputError("image required (empty string in array)");
        }
        const looksLikeWindowsDrivePath = /^[a-zA-Z]:[\\/]/.test(inputRaw);
        const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(inputRaw);
        const isFileUrl = /^file:/i.test(inputRaw);
        const isHttpUrl = /^https?:\/\//i.test(inputRaw);
        const isDataUrl = /^data:/i.test(inputRaw);
        if (hasScheme && !looksLikeWindowsDrivePath && !isFileUrl && !isHttpUrl && !isDataUrl) {
            throw new common_js_1.ToolInputError(`Unsupported image reference: ${rawInput}. Use a file path, a file:// URL, a data: URL, or an http(s) URL.`);
        }
        if (params.sandboxConfig && isHttpUrl) {
            throw new common_js_1.ToolInputError("Sandboxed music_generate does not allow remote image URLs.");
        }
        const resolvedInput = params.sandboxConfig
            ? inputRaw
            : inputRaw.startsWith("~")
                ? (0, utils_js_1.resolveUserPath)(inputRaw)
                : inputRaw;
        const resolvedPathInfo = isDataUrl
            ? { resolved: "" }
            : params.sandboxConfig
                ? await (0, tool_runtime_helpers_js_1.resolveSandboxedBridgeMediaPath)({
                    sandbox: params.sandboxConfig,
                    mediaPath: resolvedInput,
                    inboundFallbackDir: "media/inbound",
                })
                : {
                    resolved: resolvedInput.startsWith("file://")
                        ? resolvedInput.slice("file://".length)
                        : resolvedInput,
                };
        const resolvedPath = isDataUrl ? null : resolvedPathInfo.resolved;
        const localRoots = (0, media_tool_shared_js_1.resolveMediaToolLocalRoots)(params.workspaceDir, {
            workspaceOnly: params.sandboxConfig?.workspaceOnly === true,
        }, resolvedPath ? [resolvedPath] : undefined);
        const media = isDataUrl
            ? (0, image_tool_helpers_js_1.decodeDataUrl)(resolvedInput)
            : params.sandboxConfig
                ? await (0, web_media_js_1.loadWebMedia)(resolvedPath ?? resolvedInput, {
                    sandboxValidated: true,
                    readFile: (0, tool_runtime_helpers_js_1.createSandboxBridgeReadFile)({ sandbox: params.sandboxConfig }),
                })
                : await (0, web_media_js_1.loadWebMedia)(resolvedPath ?? resolvedInput, {
                    localRoots,
                });
        if (media.kind !== "image") {
            throw new common_js_1.ToolInputError(`Unsupported media type: ${media.kind ?? "unknown"}`);
        }
        const mimeType = "mimeType" in media ? media.mimeType : media.contentType;
        const fileName = "fileName" in media ? media.fileName : undefined;
        loaded.push({
            sourceImage: {
                buffer: media.buffer,
                mimeType,
                fileName,
            },
            resolvedInput,
            ...(resolvedPathInfo.rewrittenFrom ? { rewrittenFrom: resolvedPathInfo.rewrittenFrom } : {}),
        });
    }
    return loaded;
}
async function executeMusicGenerationJob(params) {
    if (params.taskHandle) {
        (0, music_generate_background_js_1.recordMusicGenerationTaskProgress)({
            handle: params.taskHandle,
            progressSummary: "Generating music",
        });
    }
    const result = await (0, runtime_js_1.generateMusic)({
        cfg: params.effectiveCfg,
        prompt: params.prompt,
        agentDir: params.agentDir,
        modelOverride: params.model,
        lyrics: params.lyrics,
        instrumental: params.instrumental,
        durationSeconds: params.durationSeconds,
        format: params.format,
        inputImages: params.loadedReferenceImages.map((entry) => entry.sourceImage),
    });
    if (params.taskHandle) {
        (0, music_generate_background_js_1.recordMusicGenerationTaskProgress)({
            handle: params.taskHandle,
            progressSummary: "Saving generated music",
        });
    }
    const configuredMediaMaxBytes = (0, configured_max_bytes_js_1.resolveConfiguredMediaMaxBytes)(params.effectiveCfg);
    const savedTracks = await Promise.all(result.tracks.map((track) => (0, store_js_1.saveMediaBuffer)(track.buffer, track.mimeType, "tool-music-generation", configuredMediaMaxBytes, params.filename || track.fileName)));
    const ignoredOverrides = result.ignoredOverrides ?? [];
    const ignoredOverrideKeys = new Set(ignoredOverrides.map((entry) => entry.key));
    const requestedDurationSeconds = result.normalization?.durationSeconds?.requested ??
        (typeof result.metadata?.requestedDurationSeconds === "number" &&
            Number.isFinite(result.metadata.requestedDurationSeconds)
            ? result.metadata.requestedDurationSeconds
            : params.durationSeconds);
    const runtimeNormalizedDurationSeconds = result.normalization?.durationSeconds?.applied ??
        (typeof result.metadata?.normalizedDurationSeconds === "number" &&
            Number.isFinite(result.metadata.normalizedDurationSeconds)
            ? result.metadata.normalizedDurationSeconds
            : undefined);
    const appliedDurationSeconds = runtimeNormalizedDurationSeconds ??
        (!ignoredOverrideKeys.has("durationSeconds") && typeof params.durationSeconds === "number"
            ? params.durationSeconds
            : undefined);
    const warning = ignoredOverrides.length > 0
        ? `Ignored unsupported overrides for ${result.provider}/${result.model}: ${ignoredOverrides.map((entry) => `${entry.key}=${String(entry.value)}`).join(", ")}.`
        : undefined;
    const lines = [
        `Generated ${savedTracks.length} track${savedTracks.length === 1 ? "" : "s"} with ${result.provider}/${result.model}.`,
        ...(warning ? [`Warning: ${warning}`] : []),
        typeof requestedDurationSeconds === "number" &&
            typeof appliedDurationSeconds === "number" &&
            requestedDurationSeconds !== appliedDurationSeconds
            ? `Duration normalized: requested ${requestedDurationSeconds}s; used ${appliedDurationSeconds}s.`
            : null,
        ...(result.lyrics?.length ? ["Lyrics returned.", ...result.lyrics] : []),
        ...savedTracks.map((track) => `MEDIA:${track.path}`),
    ].filter((entry) => Boolean(entry));
    return {
        provider: result.provider,
        model: result.model,
        savedPaths: savedTracks.map((track) => track.path),
        contentText: lines.join("\n"),
        wakeResult: lines.join("\n"),
        details: {
            provider: result.provider,
            model: result.model,
            count: savedTracks.length,
            media: {
                mediaUrls: savedTracks.map((track) => track.path),
            },
            paths: savedTracks.map((track) => track.path),
            ...(0, media_tool_shared_js_1.buildTaskRunDetails)(params.taskHandle),
            ...(!ignoredOverrideKeys.has("lyrics") && params.lyrics
                ? { requestedLyrics: params.lyrics }
                : {}),
            ...(!ignoredOverrideKeys.has("instrumental") && typeof params.instrumental === "boolean"
                ? { instrumental: params.instrumental }
                : {}),
            ...(typeof appliedDurationSeconds === "number"
                ? { durationSeconds: appliedDurationSeconds }
                : {}),
            ...(typeof requestedDurationSeconds === "number" &&
                typeof appliedDurationSeconds === "number" &&
                requestedDurationSeconds !== appliedDurationSeconds
                ? { requestedDurationSeconds }
                : {}),
            ...(!ignoredOverrideKeys.has("format") && params.format ? { format: params.format } : {}),
            ...(params.filename ? { filename: params.filename } : {}),
            ...(0, media_tool_shared_js_1.buildMediaReferenceDetails)({
                entries: params.loadedReferenceImages,
                singleKey: "image",
                pluralKey: "images",
                getResolvedInput: (entry) => entry.resolvedInput,
            }),
            ...(result.lyrics?.length ? { lyrics: result.lyrics } : {}),
            attempts: result.attempts,
            ...(result.normalization ? { normalization: result.normalization } : {}),
            metadata: result.metadata,
            ...(warning ? { warning } : {}),
            ...(ignoredOverrides.length > 0 ? { ignoredOverrides } : {}),
        },
    };
}
function createMusicGenerateTool(options) {
    const cfg = options?.config ?? (0, config_js_1.loadConfig)();
    const musicGenerationModelConfig = resolveMusicGenerationModelConfigForTool({
        cfg,
        agentDir: options?.agentDir,
    });
    if (!musicGenerationModelConfig) {
        return null;
    }
    const sandboxConfig = options?.sandbox
        ? {
            root: options.sandbox.root,
            bridge: options.sandbox.bridge,
            workspaceOnly: options.fsPolicy?.workspaceOnly === true,
        }
        : null;
    const scheduleBackgroundWork = options?.scheduleBackgroundWork ?? defaultScheduleMusicGenerateBackgroundWork;
    return {
        label: "Music Generation",
        name: "music_generate",
        displaySummary: "Generate music",
        description: "Generate music using configured providers. Generated tracks are saved under OpenClaw-managed media storage and delivered automatically as attachments.",
        parameters: MusicGenerateToolSchema,
        execute: async (_toolCallId, rawArgs) => {
            const args = rawArgs;
            const action = resolveAction(args);
            const effectiveCfg = (0, media_tool_shared_js_1.applyMusicGenerationModelConfigDefaults)(cfg, musicGenerationModelConfig) ?? cfg;
            if (action === "list") {
                return (0, music_generate_tool_actions_js_1.createMusicGenerateListActionResult)(effectiveCfg);
            }
            if (action === "status") {
                return (0, music_generate_tool_actions_js_1.createMusicGenerateStatusActionResult)(options?.agentSessionKey);
            }
            const duplicateGuardResult = (0, music_generate_tool_actions_js_1.createMusicGenerateDuplicateGuardResult)(options?.agentSessionKey);
            if (duplicateGuardResult) {
                return duplicateGuardResult;
            }
            const prompt = (0, common_js_1.readStringParam)(args, "prompt", { required: true });
            const lyrics = (0, common_js_1.readStringParam)(args, "lyrics");
            const instrumental = (0, media_tool_shared_js_1.readBooleanToolParam)(args, "instrumental");
            const model = (0, common_js_1.readStringParam)(args, "model");
            const durationSeconds = (0, common_js_1.readNumberParam)(args, "durationSeconds", {
                integer: true,
                strict: true,
            });
            const format = normalizeOutputFormat((0, common_js_1.readStringParam)(args, "format"));
            const filename = (0, common_js_1.readStringParam)(args, "filename");
            const imageInputs = normalizeReferenceImageInputs(args);
            const selectedProvider = resolveSelectedMusicGenerationProvider({
                config: effectiveCfg,
                musicGenerationModelConfig,
                modelOverride: model,
            });
            const loadedReferenceImages = await loadReferenceImages({
                inputs: imageInputs,
                workspaceDir: options?.workspaceDir,
                sandboxConfig,
            });
            validateMusicGenerationCapabilities({
                provider: selectedProvider,
                model: (0, model_ref_js_1.parseMusicGenerationModelRef)(model)?.model ?? model ?? selectedProvider?.defaultModel,
                inputImageCount: loadedReferenceImages.length,
                lyrics,
                instrumental,
                durationSeconds,
                format,
            });
            const taskHandle = (0, music_generate_background_js_1.createMusicGenerationTaskRun)({
                sessionKey: options?.agentSessionKey,
                requesterOrigin: options?.requesterOrigin,
                prompt,
                providerId: selectedProvider?.id,
            });
            const shouldDetach = Boolean(taskHandle && options?.agentSessionKey?.trim());
            if (shouldDetach) {
                scheduleBackgroundWork(async () => {
                    try {
                        const executed = await executeMusicGenerationJob({
                            effectiveCfg,
                            prompt,
                            agentDir: options?.agentDir,
                            model,
                            lyrics,
                            instrumental,
                            durationSeconds,
                            format,
                            filename,
                            loadedReferenceImages,
                            taskHandle,
                        });
                        (0, music_generate_background_js_1.completeMusicGenerationTaskRun)({
                            handle: taskHandle,
                            provider: executed.provider,
                            model: executed.model,
                            count: executed.savedPaths.length,
                            paths: executed.savedPaths,
                        });
                        try {
                            await (0, music_generate_background_js_1.wakeMusicGenerationTaskCompletion)({
                                config: effectiveCfg,
                                handle: taskHandle,
                                status: "ok",
                                statusLabel: "completed successfully",
                                result: executed.wakeResult,
                                mediaUrls: executed.savedPaths,
                            });
                        }
                        catch (error) {
                            log.warn("Music generation completion wake failed after successful generation", {
                                taskId: taskHandle?.taskId,
                                runId: taskHandle?.runId,
                                error,
                            });
                        }
                    }
                    catch (error) {
                        (0, music_generate_background_js_1.failMusicGenerationTaskRun)({
                            handle: taskHandle,
                            error,
                        });
                        await (0, music_generate_background_js_1.wakeMusicGenerationTaskCompletion)({
                            config: effectiveCfg,
                            handle: taskHandle,
                            status: "error",
                            statusLabel: "failed",
                            result: (0, errors_js_1.formatErrorMessage)(error),
                        });
                        return;
                    }
                });
                return {
                    content: [
                        {
                            type: "text",
                            text: `Background task started for music generation (${taskHandle?.taskId ?? "unknown"}). Do not call music_generate again for this request. Wait for the completion event; I'll post the finished music here when it's ready.`,
                        },
                    ],
                    details: {
                        async: true,
                        status: "started",
                        ...(0, media_tool_shared_js_1.buildTaskRunDetails)(taskHandle),
                        ...(0, media_tool_shared_js_1.buildMediaReferenceDetails)({
                            entries: loadedReferenceImages,
                            singleKey: "image",
                            pluralKey: "images",
                            getResolvedInput: (entry) => entry.resolvedInput,
                        }),
                        ...(model ? { model } : {}),
                        ...(lyrics ? { requestedLyrics: lyrics } : {}),
                        ...(typeof instrumental === "boolean" ? { instrumental } : {}),
                        ...(typeof durationSeconds === "number" ? { durationSeconds } : {}),
                        ...(format ? { format } : {}),
                        ...(filename ? { filename } : {}),
                    },
                };
            }
            try {
                const executed = await executeMusicGenerationJob({
                    effectiveCfg,
                    prompt,
                    agentDir: options?.agentDir,
                    lyrics,
                    instrumental,
                    durationSeconds,
                    model,
                    format,
                    filename,
                    loadedReferenceImages,
                    taskHandle,
                });
                (0, music_generate_background_js_1.completeMusicGenerationTaskRun)({
                    handle: taskHandle,
                    provider: executed.provider,
                    model: executed.model,
                    count: executed.savedPaths.length,
                    paths: executed.savedPaths,
                });
                return {
                    content: [{ type: "text", text: executed.contentText }],
                    details: executed.details,
                };
            }
            catch (error) {
                (0, music_generate_background_js_1.failMusicGenerationTaskRun)({
                    handle: taskHandle,
                    error,
                });
                throw error;
            }
        },
    };
}
