"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCliNoOutputTimeoutMs = exports.buildCliSupervisorScopeKey = void 0;
exports.enqueueCliRun = enqueueCliRun;
exports.resolveCliRunQueueKey = resolveCliRunQueueKey;
exports.buildSystemPrompt = buildSystemPrompt;
exports.normalizeCliModel = normalizeCliModel;
exports.resolveSystemPromptUsage = resolveSystemPromptUsage;
exports.resolveSessionIdToSend = resolveSessionIdToSend;
exports.resolvePromptInput = resolvePromptInput;
exports.appendImagePathsToPrompt = appendImagePathsToPrompt;
exports.loadPromptRefImages = loadPromptRefImages;
exports.writeCliImages = writeCliImages;
exports.writeCliSystemPromptFile = writeCliSystemPromptFile;
exports.prepareCliPromptImagePayload = prepareCliPromptImagePayload;
exports.buildCliArgs = buildCliArgs;
const node_crypto_1 = __importDefault(require("node:crypto"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const keyed_async_queue_1 = require("openclaw/plugin-sdk/keyed-async-queue");
const tmp_openclaw_dir_js_1 = require("../../infra/tmp-openclaw-dir.js");
const constants_js_1 = require("../../media/constants.js");
const mime_js_1 = require("../../media/mime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const tts_js_1 = require("../../tts/tts.js");
const model_alias_lines_js_1 = require("../model-alias-lines.js");
const model_selection_js_1 = require("../model-selection.js");
const owner_display_js_1 = require("../owner-display.js");
const images_js_1 = require("../pi-embedded-runner/run/images.js");
const shell_utils_js_1 = require("../shell-utils.js");
const system_prompt_cache_boundary_js_1 = require("../system-prompt-cache-boundary.js");
const system_prompt_params_js_1 = require("../system-prompt-params.js");
const system_prompt_js_1 = require("../system-prompt.js");
const tool_images_js_1 = require("../tool-images.js");
const toml_inline_js_1 = require("./toml-inline.js");
var reliability_js_1 = require("./reliability.js");
Object.defineProperty(exports, "buildCliSupervisorScopeKey", { enumerable: true, get: function () { return reliability_js_1.buildCliSupervisorScopeKey; } });
Object.defineProperty(exports, "resolveCliNoOutputTimeoutMs", { enumerable: true, get: function () { return reliability_js_1.resolveCliNoOutputTimeoutMs; } });
const CLI_RUN_QUEUE = new keyed_async_queue_1.KeyedAsyncQueue();
function isClaudeCliProvider(providerId) {
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(providerId) === "claude-cli";
}
function enqueueCliRun(key, task) {
    return CLI_RUN_QUEUE.enqueue(key, task);
}
function resolveCliRunQueueKey(params) {
    if (params.serialize === false) {
        return `${params.backendId}:${params.runId}`;
    }
    if (isClaudeCliProvider(params.backendId)) {
        const sessionId = params.cliSessionId?.trim();
        if (sessionId) {
            return `${params.backendId}:session:${sessionId}`;
        }
        const workspaceDir = params.workspaceDir.trim();
        if (workspaceDir) {
            return `${params.backendId}:workspace:${workspaceDir}`;
        }
    }
    return params.backendId;
}
function buildSystemPrompt(params) {
    const defaultModelRef = (0, model_selection_js_1.resolveDefaultModelForAgent)({
        cfg: params.config ?? {},
        agentId: params.agentId,
    });
    const defaultModelLabel = `${defaultModelRef.provider}/${defaultModelRef.model}`;
    const { runtimeInfo, userTimezone, userTime, userTimeFormat } = (0, system_prompt_params_js_1.buildSystemPromptParams)({
        config: params.config,
        agentId: params.agentId,
        workspaceDir: params.workspaceDir,
        cwd: process.cwd(),
        runtime: {
            host: "openclaw",
            os: `${node_os_1.default.type()} ${node_os_1.default.release()}`,
            arch: node_os_1.default.arch(),
            node: process.version,
            model: params.modelDisplay,
            defaultModel: defaultModelLabel,
            shell: (0, shell_utils_js_1.detectRuntimeShell)(),
        },
    });
    const ttsHint = params.config ? (0, tts_js_1.buildTtsSystemPromptHint)(params.config) : undefined;
    const ownerDisplay = (0, owner_display_js_1.resolveOwnerDisplaySetting)(params.config);
    return (0, system_prompt_js_1.buildAgentSystemPrompt)({
        workspaceDir: params.workspaceDir,
        defaultThinkLevel: params.defaultThinkLevel,
        extraSystemPrompt: params.extraSystemPrompt,
        ownerNumbers: params.ownerNumbers,
        ownerDisplay: ownerDisplay.ownerDisplay,
        ownerDisplaySecret: ownerDisplay.ownerDisplaySecret,
        reasoningTagHint: false,
        heartbeatPrompt: params.heartbeatPrompt,
        docsPath: params.docsPath,
        acpEnabled: params.config?.acp?.enabled !== false,
        runtimeInfo,
        toolNames: params.tools.map((tool) => tool.name),
        modelAliasLines: (0, model_alias_lines_js_1.buildModelAliasLines)(params.config),
        skillsPrompt: params.skillsPrompt,
        userTimezone,
        userTime,
        userTimeFormat,
        contextFiles: params.contextFiles,
        ttsHint,
        memoryCitationsMode: params.config?.memory?.citations,
    });
}
function normalizeCliModel(modelId, backend) {
    const trimmed = modelId.trim();
    if (!trimmed) {
        return trimmed;
    }
    const direct = backend.modelAliases?.[trimmed];
    if (direct) {
        return direct;
    }
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
    const mapped = backend.modelAliases?.[lower];
    if (mapped) {
        return mapped;
    }
    return trimmed;
}
function resolveSystemPromptUsage(params) {
    const systemPrompt = params.systemPrompt?.trim();
    if (!systemPrompt) {
        return null;
    }
    const when = params.backend.systemPromptWhen ?? "first";
    if (when === "never") {
        return null;
    }
    if (when === "first" && !params.isNewSession) {
        return null;
    }
    if (!params.backend.systemPromptArg?.trim() &&
        !params.backend.systemPromptFileConfigKey?.trim()) {
        return null;
    }
    return systemPrompt;
}
function resolveSessionIdToSend(params) {
    const mode = params.backend.sessionMode ?? "always";
    const existing = params.cliSessionId?.trim();
    if (mode === "none") {
        return { sessionId: undefined, isNew: !existing };
    }
    if (mode === "existing") {
        return { sessionId: existing, isNew: !existing };
    }
    if (existing) {
        return { sessionId: existing, isNew: false };
    }
    return { sessionId: node_crypto_1.default.randomUUID(), isNew: true };
}
function resolvePromptInput(params) {
    const inputMode = params.backend.input ?? "arg";
    if (inputMode === "stdin") {
        return { stdin: params.prompt };
    }
    if (params.backend.maxPromptArgChars && params.prompt.length > params.backend.maxPromptArgChars) {
        return { stdin: params.prompt };
    }
    return { argsPrompt: params.prompt };
}
function resolveCliImagePath(image) {
    const ext = (0, mime_js_1.extensionForMime)(image.mimeType) ?? ".bin";
    const digest = node_crypto_1.default
        .createHash("sha256")
        .update(image.mimeType)
        .update("\0")
        .update(image.data)
        .digest("hex");
    return node_path_1.default.join((0, tmp_openclaw_dir_js_1.resolvePreferredOpenClawTmpDir)(), "openclaw-cli-images", `${digest}${ext}`);
}
function resolveCliImageRoot(params) {
    if (params.backend.imagePathScope === "workspace") {
        return node_path_1.default.join(params.workspaceDir, ".openclaw-cli-images");
    }
    return node_path_1.default.join((0, tmp_openclaw_dir_js_1.resolvePreferredOpenClawTmpDir)(), "openclaw-cli-images");
}
function appendImagePathsToPrompt(prompt, paths, prefix = "") {
    if (!paths.length) {
        return prompt;
    }
    const trimmed = prompt.trimEnd();
    const separator = trimmed ? "\n\n" : "";
    return `${trimmed}${separator}${paths.map((entry) => `${prefix}${entry}`).join("\n")}`;
}
async function loadPromptRefImages(params) {
    const refs = (0, images_js_1.detectImageReferences)(params.prompt);
    if (refs.length === 0) {
        return [];
    }
    const maxBytes = params.maxBytes ?? constants_js_1.MAX_IMAGE_BYTES;
    const seen = new Set();
    const images = [];
    for (const ref of refs) {
        const key = `${ref.type}:${ref.resolved}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        const image = await (0, images_js_1.loadImageFromRef)(ref, params.workspaceDir, {
            maxBytes,
            workspaceOnly: params.workspaceOnly,
            sandbox: params.sandbox,
        });
        if (image) {
            images.push(image);
        }
    }
    const { images: sanitizedImages } = await (0, tool_images_js_1.sanitizeImageBlocks)(images, "prompt:images", {
        maxBytes,
    });
    return sanitizedImages;
}
async function writeCliImages(params) {
    const imageRoot = resolveCliImageRoot({
        backend: params.backend,
        workspaceDir: params.workspaceDir,
    });
    await promises_1.default.mkdir(imageRoot, { recursive: true, mode: 0o700 });
    const paths = [];
    for (let i = 0; i < params.images.length; i += 1) {
        const image = params.images[i];
        const fileName = node_path_1.default.basename(resolveCliImagePath(image));
        const filePath = node_path_1.default.join(imageRoot, fileName);
        const buffer = Buffer.from(image.data, "base64");
        await promises_1.default.writeFile(filePath, buffer, { mode: 0o600 });
        paths.push(filePath);
    }
    // Keep content-addressed image paths stable across Claude CLI runs so prompt
    // text and argv don't churn on every turn with fresh temp-dir suffixes.
    const cleanup = async () => { };
    return { paths, cleanup };
}
async function writeCliSystemPromptFile(params) {
    if (!params.backend.systemPromptFileConfigKey?.trim()) {
        return { cleanup: async () => { } };
    }
    const tempDir = await promises_1.default.mkdtemp(node_path_1.default.join((0, tmp_openclaw_dir_js_1.resolvePreferredOpenClawTmpDir)(), "openclaw-cli-system-prompt-"));
    const filePath = node_path_1.default.join(tempDir, "system-prompt.md");
    await promises_1.default.writeFile(filePath, (0, system_prompt_cache_boundary_js_1.stripSystemPromptCacheBoundary)(params.systemPrompt), {
        encoding: "utf-8",
        mode: 0o600,
    });
    return {
        filePath,
        cleanup: async () => {
            await promises_1.default.rm(tempDir, { recursive: true, force: true });
        },
    };
}
async function prepareCliPromptImagePayload(params) {
    let prompt = params.prompt;
    const resolvedImages = params.images && params.images.length > 0
        ? params.images
        : await loadPromptRefImages({ prompt, workspaceDir: params.workspaceDir });
    if (resolvedImages.length === 0) {
        return { prompt };
    }
    const imagePayload = await writeCliImages({
        backend: params.backend,
        workspaceDir: params.workspaceDir,
        images: resolvedImages,
    });
    const imagePaths = imagePayload.paths;
    if (!params.backend.imageArg ||
        params.backend.input === "stdin" ||
        params.backend.imageArg === "@") {
        prompt = appendImagePathsToPrompt(prompt, imagePaths, params.backend.imageArg === "@" ? "@" : "");
    }
    return {
        prompt,
        imagePaths,
        cleanupImages: imagePayload.cleanup,
    };
}
function buildCliArgs(params) {
    const args = [...params.baseArgs];
    if (params.backend.modelArg && params.modelId) {
        args.push(params.backend.modelArg, params.modelId);
    }
    if (!params.useResume &&
        params.systemPrompt &&
        params.systemPromptFilePath &&
        params.backend.systemPromptFileConfigKey) {
        args.push(params.backend.systemPromptFileConfigArg ?? "-c", (0, toml_inline_js_1.formatTomlConfigOverride)(params.backend.systemPromptFileConfigKey, params.systemPromptFilePath));
    }
    else if (!params.useResume && params.systemPrompt && params.backend.systemPromptArg) {
        args.push(params.backend.systemPromptArg, (0, system_prompt_cache_boundary_js_1.stripSystemPromptCacheBoundary)(params.systemPrompt));
    }
    if (!params.useResume && params.sessionId) {
        if (params.backend.sessionArgs && params.backend.sessionArgs.length > 0) {
            for (const entry of params.backend.sessionArgs) {
                args.push(entry.replaceAll("{sessionId}", params.sessionId));
            }
        }
        else if (params.backend.sessionArg) {
            args.push(params.backend.sessionArg, params.sessionId);
        }
    }
    if (params.imagePaths && params.imagePaths.length > 0) {
        const mode = params.backend.imageMode ?? "repeat";
        const imageArg = params.backend.imageArg;
        if (imageArg && imageArg !== "@") {
            if (mode === "list") {
                args.push(imageArg, params.imagePaths.join(","));
            }
            else {
                for (const imagePath of params.imagePaths) {
                    args.push(imageArg, imagePath);
                }
            }
        }
    }
    if (params.promptArg !== undefined) {
        let replacedPromptPlaceholder = false;
        for (let i = 0; i < args.length; i += 1) {
            if (args[i] === "{prompt}") {
                args[i] = params.promptArg;
                replacedPromptPlaceholder = true;
            }
        }
        if (replacedPromptPlaceholder) {
            return args;
        }
        args.push(params.promptArg);
    }
    return args;
}
