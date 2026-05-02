"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeMediaAttachments = exports.createMediaAttachmentCache = void 0;
exports.buildProviderRegistry = buildProviderRegistry;
exports.resolveMediaAttachmentLocalRoots = resolveMediaAttachmentLocalRoots;
exports.clearMediaUnderstandingBinaryCacheForTests = clearMediaUnderstandingBinaryCacheForTests;
exports.resolveAutoImageModel = resolveAutoImageModel;
exports.runCapability = runCapability;
const node_fs_1 = require("node:fs");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const model_auth_js_1 = require("../agents/model-auth.js");
const model_catalog_js_1 = require("../agents/model-catalog.js");
const provider_id_js_1 = require("../agents/provider-id.js");
const model_input_js_1 = require("../config/model-input.js");
const globals_js_1 = require("../globals.js");
const logger_js_1 = require("../logger.js");
const channel_inbound_roots_js_1 = require("../media/channel-inbound-roots.js");
const inbound_path_policy_js_1 = require("../media/inbound-path-policy.js");
const local_roots_js_1 = require("../media/local-roots.js");
const exec_js_1 = require("../process/exec.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const string_coerce_js_2 = require("../shared/string-coerce.js");
const attachments_js_1 = require("./attachments.js");
const defaults_js_1 = require("./defaults.js");
const errors_js_1 = require("./errors.js");
const fs_js_1 = require("./fs.js");
const output_extract_js_1 = require("./output-extract.js");
const provider_registry_js_1 = require("./provider-registry.js");
const resolve_js_1 = require("./resolve.js");
const runner_entries_js_1 = require("./runner.entries.js");
var runner_attachments_js_1 = require("./runner.attachments.js");
Object.defineProperty(exports, "createMediaAttachmentCache", { enumerable: true, get: function () { return runner_attachments_js_1.createMediaAttachmentCache; } });
Object.defineProperty(exports, "normalizeMediaAttachments", { enumerable: true, get: function () { return runner_attachments_js_1.normalizeMediaAttachments; } });
function providerSupportsCapability(provider, capability) {
    if (!provider) {
        return false;
    }
    if (capability === "audio") {
        return Boolean(provider.transcribeAudio);
    }
    if (capability === "image") {
        return Boolean(provider.describeImage);
    }
    return Boolean(provider.describeVideo);
}
function resolveConfiguredKeyProviderOrder(params) {
    const configuredProviders = Object.keys(params.cfg.models?.providers ?? {})
        .map((providerId) => (0, provider_registry_js_1.normalizeMediaProviderId)(providerId))
        .filter(Boolean)
        .filter((providerId, index, values) => values.indexOf(providerId) === index)
        .filter((providerId) => providerSupportsCapability(params.providerRegistry.get(providerId), params.capability));
    return [...new Set([...configuredProviders, ...params.fallbackProviders])];
}
function resolveConfiguredImageModelId(params) {
    const providerCfg = (0, provider_id_js_1.findNormalizedProviderValue)(params.cfg.models?.providers, params.providerId);
    const configured = providerCfg?.models?.find((entry) => {
        const id = entry?.id?.trim();
        return Boolean(id) && entry?.input?.includes("image");
    });
    const id = configured?.id?.trim();
    return id || undefined;
}
function resolveCatalogImageModelId(params) {
    const matches = params.catalog.filter((entry) => (0, provider_registry_js_1.normalizeMediaProviderId)(entry.provider) === params.providerId && (0, model_catalog_js_1.modelSupportsVision)(entry));
    if (matches.length === 0) {
        return undefined;
    }
    const autoEntry = matches.find((entry) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(entry.id) === "auto");
    return (0, string_coerce_js_2.normalizeOptionalString)((autoEntry ?? matches[0])?.id);
}
async function resolveAutoImageModelId(params) {
    const explicit = (0, string_coerce_js_2.normalizeOptionalString)(params.explicitModel);
    if (explicit) {
        return explicit;
    }
    const configuredModel = resolveConfiguredImageModelId(params);
    if (configuredModel) {
        return configuredModel;
    }
    const defaultModel = (0, defaults_js_1.resolveDefaultMediaModel)({
        cfg: params.cfg,
        providerId: params.providerId,
        capability: "image",
    });
    if (defaultModel) {
        return defaultModel;
    }
    const catalog = await (0, model_catalog_js_1.loadModelCatalog)({ config: params.cfg });
    return resolveCatalogImageModelId({
        providerId: params.providerId,
        catalog,
    });
}
function buildProviderRegistry(overrides, cfg) {
    return (0, provider_registry_js_1.buildMediaUnderstandingRegistry)(overrides, cfg);
}
function resolveMediaAttachmentLocalRoots(params) {
    return (0, inbound_path_policy_js_1.mergeInboundPathRoots)((0, local_roots_js_1.getDefaultMediaLocalRoots)(), (0, channel_inbound_roots_js_1.resolveChannelInboundAttachmentRoots)(params));
}
const binaryCache = new Map();
const geminiProbeCache = new Map();
function clearMediaUnderstandingBinaryCacheForTests() {
    binaryCache.clear();
    geminiProbeCache.clear();
}
function expandHomeDir(value) {
    if (!value.startsWith("~")) {
        return value;
    }
    const home = node_os_1.default.homedir();
    if (value === "~") {
        return home;
    }
    if (value.startsWith("~/")) {
        return node_path_1.default.join(home, value.slice(2));
    }
    return value;
}
function hasPathSeparator(value) {
    return value.includes("/") || value.includes("\\");
}
function candidateBinaryNames(name) {
    if (process.platform !== "win32") {
        return [name];
    }
    const ext = node_path_1.default.extname(name);
    if (ext) {
        return [name];
    }
    const pathext = (process.env.PATHEXT ?? ".EXE;.CMD;.BAT;.COM")
        .split(";")
        .map((item) => item.trim())
        .filter(Boolean)
        .map((item) => (item.startsWith(".") ? item : `.${item}`));
    const unique = Array.from(new Set(pathext));
    return [name, ...unique.map((item) => `${name}${item}`)];
}
async function isExecutable(filePath) {
    try {
        const stat = await promises_1.default.stat(filePath);
        if (!stat.isFile()) {
            return false;
        }
        if (process.platform === "win32") {
            return true;
        }
        await promises_1.default.access(filePath, node_fs_1.constants.X_OK);
        return true;
    }
    catch {
        return false;
    }
}
async function findBinary(name) {
    const cached = binaryCache.get(name);
    if (cached) {
        return cached;
    }
    const resolved = (async () => {
        const direct = expandHomeDir(name.trim());
        if (direct && hasPathSeparator(direct)) {
            for (const candidate of candidateBinaryNames(direct)) {
                if (await isExecutable(candidate)) {
                    return candidate;
                }
            }
        }
        const searchName = name.trim();
        if (!searchName) {
            return null;
        }
        const pathEntries = (process.env.PATH ?? "").split(node_path_1.default.delimiter);
        const candidates = candidateBinaryNames(searchName);
        for (const entryRaw of pathEntries) {
            const entry = expandHomeDir(entryRaw.trim().replace(/^"(.*)"$/, "$1"));
            if (!entry) {
                continue;
            }
            for (const candidate of candidates) {
                const fullPath = node_path_1.default.join(entry, candidate);
                if (await isExecutable(fullPath)) {
                    return fullPath;
                }
            }
        }
        return null;
    })();
    binaryCache.set(name, resolved);
    return resolved;
}
async function hasBinary(name) {
    return Boolean(await findBinary(name));
}
async function probeGeminiCli() {
    const cached = geminiProbeCache.get("gemini");
    if (cached) {
        return cached;
    }
    const resolved = (async () => {
        if (!(await hasBinary("gemini"))) {
            return false;
        }
        try {
            const { stdout } = await (0, exec_js_1.runExec)("gemini", ["--output-format", "json", "ok"], {
                timeoutMs: 8000,
            });
            return Boolean((0, output_extract_js_1.extractGeminiResponse)(stdout) ?? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(stdout).includes("ok"));
        }
        catch {
            return false;
        }
    })();
    geminiProbeCache.set("gemini", resolved);
    return resolved;
}
async function resolveLocalWhisperCppEntry() {
    if (!(await hasBinary("whisper-cli"))) {
        return null;
    }
    const envModel = process.env.WHISPER_CPP_MODEL?.trim();
    const defaultModel = "/opt/homebrew/share/whisper-cpp/for-tests-ggml-tiny.bin";
    const modelPath = envModel && (await (0, fs_js_1.fileExists)(envModel)) ? envModel : defaultModel;
    if (!(await (0, fs_js_1.fileExists)(modelPath))) {
        return null;
    }
    return {
        type: "cli",
        command: "whisper-cli",
        args: ["-m", modelPath, "-otxt", "-of", "{{OutputBase}}", "-np", "-nt", "{{MediaPath}}"],
    };
}
async function resolveLocalWhisperEntry() {
    if (!(await hasBinary("whisper"))) {
        return null;
    }
    return {
        type: "cli",
        command: "whisper",
        args: [
            "--model",
            "turbo",
            "--output_format",
            "txt",
            "--output_dir",
            "{{OutputDir}}",
            "--verbose",
            "False",
            "{{MediaPath}}",
        ],
    };
}
async function resolveSherpaOnnxEntry() {
    if (!(await hasBinary("sherpa-onnx-offline"))) {
        return null;
    }
    const modelDir = process.env.SHERPA_ONNX_MODEL_DIR?.trim();
    if (!modelDir) {
        return null;
    }
    const tokens = node_path_1.default.join(modelDir, "tokens.txt");
    const encoder = node_path_1.default.join(modelDir, "encoder.onnx");
    const decoder = node_path_1.default.join(modelDir, "decoder.onnx");
    const joiner = node_path_1.default.join(modelDir, "joiner.onnx");
    if (!(await (0, fs_js_1.fileExists)(tokens))) {
        return null;
    }
    if (!(await (0, fs_js_1.fileExists)(encoder))) {
        return null;
    }
    if (!(await (0, fs_js_1.fileExists)(decoder))) {
        return null;
    }
    if (!(await (0, fs_js_1.fileExists)(joiner))) {
        return null;
    }
    return {
        type: "cli",
        command: "sherpa-onnx-offline",
        args: [
            `--tokens=${tokens}`,
            `--encoder=${encoder}`,
            `--decoder=${decoder}`,
            `--joiner=${joiner}`,
            "{{MediaPath}}",
        ],
    };
}
async function resolveLocalAudioEntry() {
    const sherpa = await resolveSherpaOnnxEntry();
    if (sherpa) {
        return sherpa;
    }
    const whisperCpp = await resolveLocalWhisperCppEntry();
    if (whisperCpp) {
        return whisperCpp;
    }
    return await resolveLocalWhisperEntry();
}
async function resolveGeminiCliEntry(_capability) {
    if (!(await probeGeminiCli())) {
        return null;
    }
    return {
        type: "cli",
        command: "gemini",
        args: [
            "--output-format",
            "json",
            "--allowed-tools",
            "read_many_files",
            "--include-directories",
            "{{MediaDir}}",
            "{{Prompt}}",
            "Use read_many_files to read {{MediaPath}} and respond with only the text output.",
        ],
    };
}
async function resolveKeyEntry(params) {
    const { cfg, agentDir, providerRegistry, capability } = params;
    const checkProvider = async (providerId, model) => {
        const provider = (0, provider_registry_js_1.getMediaUnderstandingProvider)(providerId, providerRegistry);
        if (!provider) {
            return null;
        }
        if (capability === "audio" && !provider.transcribeAudio) {
            return null;
        }
        if (capability === "image" && !provider.describeImage) {
            return null;
        }
        if (capability === "video" && !provider.describeVideo) {
            return null;
        }
        if (!(await (0, model_auth_js_1.hasAvailableAuthForProvider)({
            provider: providerId,
            cfg,
            agentDir,
        }))) {
            return null;
        }
        const resolvedModel = capability === "image"
            ? await resolveAutoImageModelId({ cfg, providerId, explicitModel: model })
            : model;
        if (capability === "image" && !resolvedModel) {
            return null;
        }
        return { type: "provider", provider: providerId, model: resolvedModel };
    };
    const activeProvider = params.activeModel?.provider?.trim();
    if (activeProvider) {
        const activeEntry = await checkProvider(activeProvider, params.activeModel?.model);
        if (activeEntry) {
            return activeEntry;
        }
    }
    for (const providerId of resolveConfiguredKeyProviderOrder({
        cfg,
        providerRegistry,
        capability,
        fallbackProviders: (0, defaults_js_1.resolveAutoMediaKeyProviders)({
            cfg,
            capability,
            providerRegistry,
        }),
    })) {
        const entry = await checkProvider(providerId, undefined);
        if (entry) {
            return entry;
        }
    }
    return null;
}
function resolveImageModelFromAgentDefaults(cfg) {
    const refs = [];
    const primary = (0, model_input_js_1.resolveAgentModelPrimaryValue)(cfg.agents?.defaults?.imageModel);
    if (primary?.trim()) {
        refs.push(primary.trim());
    }
    for (const fb of (0, model_input_js_1.resolveAgentModelFallbackValues)(cfg.agents?.defaults?.imageModel)) {
        if (fb?.trim()) {
            refs.push(fb.trim());
        }
    }
    if (refs.length === 0) {
        return [];
    }
    const entries = [];
    for (const ref of refs) {
        const slashIdx = ref.indexOf("/");
        if (slashIdx <= 0 || slashIdx >= ref.length - 1) {
            continue;
        }
        entries.push({
            type: "provider",
            provider: ref.slice(0, slashIdx),
            model: ref.slice(slashIdx + 1),
        });
    }
    return entries;
}
async function resolveAutoEntries(params) {
    const activeEntry = await resolveActiveModelEntry(params);
    if (activeEntry) {
        return [activeEntry];
    }
    if (params.capability === "audio") {
        const localAudio = await resolveLocalAudioEntry();
        if (localAudio) {
            return [localAudio];
        }
    }
    if (params.capability === "image") {
        const imageModelEntries = resolveImageModelFromAgentDefaults(params.cfg);
        if (imageModelEntries.length > 0) {
            return imageModelEntries;
        }
    }
    const gemini = await resolveGeminiCliEntry(params.capability);
    if (gemini) {
        return [gemini];
    }
    const keys = await resolveKeyEntry(params);
    if (keys) {
        return [keys];
    }
    return [];
}
async function resolveAutoImageModel(params) {
    const providerRegistry = buildProviderRegistry(undefined, params.cfg);
    const toActive = (entry) => {
        if (!entry || entry.type === "cli") {
            return null;
        }
        const provider = entry.provider;
        const model = entry.model?.trim();
        if (!provider || !model) {
            return null;
        }
        return { provider, model };
    };
    const activeEntry = await resolveActiveModelEntry({
        cfg: params.cfg,
        agentDir: params.agentDir,
        providerRegistry,
        capability: "image",
        activeModel: params.activeModel,
    });
    const resolvedActive = toActive(activeEntry);
    if (resolvedActive) {
        return resolvedActive;
    }
    const keyEntry = await resolveKeyEntry({
        cfg: params.cfg,
        agentDir: params.agentDir,
        providerRegistry,
        capability: "image",
        activeModel: params.activeModel,
    });
    return toActive(keyEntry);
}
async function resolveActiveModelEntry(params) {
    const activeProviderRaw = params.activeModel?.provider?.trim();
    if (!activeProviderRaw) {
        return null;
    }
    const providerId = (0, provider_registry_js_1.normalizeMediaProviderId)(activeProviderRaw);
    if (!providerId) {
        return null;
    }
    const provider = (0, provider_registry_js_1.getMediaUnderstandingProvider)(providerId, params.providerRegistry);
    if (!provider) {
        return null;
    }
    if (params.capability === "audio" && !provider.transcribeAudio) {
        return null;
    }
    if (params.capability === "image" && !provider.describeImage) {
        return null;
    }
    if (params.capability === "video" && !provider.describeVideo) {
        return null;
    }
    const hasAuth = await (0, model_auth_js_1.hasAvailableAuthForProvider)({
        provider: providerId,
        cfg: params.cfg,
        agentDir: params.agentDir,
    });
    if (!hasAuth) {
        return null;
    }
    const model = params.capability === "image"
        ? await resolveAutoImageModelId({
            cfg: params.cfg,
            providerId,
            explicitModel: params.activeModel?.model,
        })
        : params.activeModel?.model;
    if (params.capability === "image" && !model) {
        return null;
    }
    return {
        type: "provider",
        provider: providerId,
        model,
    };
}
async function runAttachmentEntries(params) {
    const { entries, capability } = params;
    const attempts = [];
    for (const entry of entries) {
        const entryType = entry.type ?? (entry.command ? "cli" : "provider");
        try {
            const result = entryType === "cli"
                ? await (0, runner_entries_js_1.runCliEntry)({
                    capability,
                    entry,
                    cfg: params.cfg,
                    ctx: params.ctx,
                    attachmentIndex: params.attachmentIndex,
                    cache: params.cache,
                    config: params.config,
                })
                : await (0, runner_entries_js_1.runProviderEntry)({
                    capability,
                    entry,
                    cfg: params.cfg,
                    ctx: params.ctx,
                    attachmentIndex: params.attachmentIndex,
                    cache: params.cache,
                    agentDir: params.agentDir,
                    providerRegistry: params.providerRegistry,
                    config: params.config,
                });
            if (result) {
                const decision = (0, runner_entries_js_1.buildModelDecision)({ entry, entryType, outcome: "success" });
                if (result.provider) {
                    decision.provider = result.provider;
                }
                if (result.model) {
                    decision.model = result.model;
                }
                attempts.push(decision);
                return { output: result, attempts };
            }
            attempts.push((0, runner_entries_js_1.buildModelDecision)({ entry, entryType, outcome: "skipped", reason: "empty output" }));
        }
        catch (err) {
            if ((0, errors_js_1.isMediaUnderstandingSkipError)(err)) {
                attempts.push((0, runner_entries_js_1.buildModelDecision)({
                    entry,
                    entryType,
                    outcome: "skipped",
                    reason: `${err.reason}: ${err.message}`,
                }));
                if ((0, globals_js_1.shouldLogVerbose)()) {
                    (0, globals_js_1.logVerbose)(`Skipping ${capability} model due to ${err.reason}: ${err.message}`);
                }
                continue;
            }
            attempts.push((0, runner_entries_js_1.buildModelDecision)({
                entry,
                entryType,
                outcome: "failed",
                reason: String(err),
            }));
            if ((0, globals_js_1.shouldLogVerbose)()) {
                (0, globals_js_1.logVerbose)(`${capability} understanding failed: ${String(err)}`);
            }
        }
    }
    return { output: null, attempts };
}
function hasFailedMediaAttempt(attachments) {
    return attachments.some((attachment) => attachment.attempts.some((attempt) => attempt.outcome === "failed"));
}
async function runCapability(params) {
    const { capability, cfg, ctx } = params;
    const config = params.config ?? cfg.tools?.media?.[capability];
    if (config?.enabled === false) {
        return {
            outputs: [],
            decision: { capability, outcome: "disabled", attachments: [] },
        };
    }
    const attachmentPolicy = config?.attachments;
    const selected = (0, attachments_js_1.selectAttachments)({
        capability,
        attachments: params.media,
        policy: attachmentPolicy,
    });
    if (selected.length === 0) {
        return {
            outputs: [],
            decision: { capability, outcome: "no-attachment", attachments: [] },
        };
    }
    const scopeDecision = (0, resolve_js_1.resolveScopeDecision)({ scope: config?.scope, ctx });
    if (scopeDecision === "deny") {
        if ((0, globals_js_1.shouldLogVerbose)()) {
            (0, globals_js_1.logVerbose)(`${capability} understanding disabled by scope policy.`);
        }
        return {
            outputs: [],
            decision: {
                capability,
                outcome: "scope-deny",
                attachments: selected.map((item) => ({ attachmentIndex: item.index, attempts: [] })),
            },
        };
    }
    // Skip image understanding when the primary model supports vision natively.
    // The image will be injected directly into the model context instead.
    const activeProvider = params.activeModel?.provider?.trim();
    if (capability === "image" && activeProvider) {
        const catalog = await (0, model_catalog_js_1.loadModelCatalog)({ config: cfg });
        const entry = (0, model_catalog_js_1.findModelInCatalog)(catalog, activeProvider, params.activeModel?.model ?? "");
        if ((0, model_catalog_js_1.modelSupportsVision)(entry)) {
            if ((0, globals_js_1.shouldLogVerbose)()) {
                (0, globals_js_1.logVerbose)("Skipping image understanding: primary model supports vision natively");
            }
            const model = params.activeModel?.model?.trim();
            const reason = "primary model supports vision natively";
            return {
                outputs: [],
                decision: {
                    capability,
                    outcome: "skipped",
                    attachments: selected.map((item) => {
                        const attempt = {
                            type: "provider",
                            provider: activeProvider,
                            model: model || undefined,
                            outcome: "skipped",
                            reason,
                        };
                        return {
                            attachmentIndex: item.index,
                            attempts: [attempt],
                            chosen: attempt,
                        };
                    }),
                },
            };
        }
    }
    const entries = (0, resolve_js_1.resolveModelEntries)({
        cfg,
        capability,
        config,
        providerRegistry: params.providerRegistry,
    });
    let resolvedEntries = entries;
    if (resolvedEntries.length === 0) {
        resolvedEntries = await resolveAutoEntries({
            cfg,
            agentDir: params.agentDir,
            providerRegistry: params.providerRegistry,
            capability,
            activeModel: params.activeModel,
        });
    }
    if (resolvedEntries.length === 0) {
        return {
            outputs: [],
            decision: {
                capability,
                outcome: "skipped",
                attachments: selected.map((item) => ({ attachmentIndex: item.index, attempts: [] })),
            },
        };
    }
    const outputs = [];
    const attachmentDecisions = [];
    for (const attachment of selected) {
        const { output, attempts } = await runAttachmentEntries({
            capability,
            cfg,
            ctx,
            attachmentIndex: attachment.index,
            agentDir: params.agentDir,
            providerRegistry: params.providerRegistry,
            cache: params.attachments,
            entries: resolvedEntries,
            config,
        });
        if (output) {
            outputs.push(output);
        }
        attachmentDecisions.push({
            attachmentIndex: attachment.index,
            attempts,
            chosen: attempts.find((attempt) => attempt.outcome === "success"),
        });
    }
    const decision = {
        capability,
        outcome: outputs.length > 0
            ? "success"
            : hasFailedMediaAttempt(attachmentDecisions)
                ? "failed"
                : "skipped",
        attachments: attachmentDecisions,
    };
    if (decision.outcome === "failed") {
        (0, logger_js_1.logWarn)(`media-understanding: ${(0, runner_entries_js_1.formatDecisionSummary)(decision)}`);
    }
    else if ((0, globals_js_1.shouldLogVerbose)()) {
        (0, globals_js_1.logVerbose)(`Media understanding ${(0, runner_entries_js_1.formatDecisionSummary)(decision)}`);
    }
    return {
        outputs,
        decision,
    };
}
