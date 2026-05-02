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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerCapabilityCli = registerCapabilityCli;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const agent_command_js_1 = require("../agents/agent-command.js");
const agent_scope_js_1 = require("../agents/agent-scope.js");
const auth_profiles_js_1 = require("../agents/auth-profiles.js");
const store_js_1 = require("../agents/auth-profiles/store.js");
const memory_search_js_1 = require("../agents/memory-search.js");
const model_catalog_js_1 = require("../agents/model-catalog.js");
const models_js_1 = require("../commands/models.js");
const config_js_1 = require("../config/config.js");
const model_input_js_1 = require("../config/model-input.js");
const call_js_1 = require("../gateway/call.js");
const connection_details_js_1 = require("../gateway/connection-details.js");
const net_js_1 = require("../gateway/net.js");
const client_info_js_1 = require("../gateway/protocol/client-info.js");
const runtime_js_1 = require("../image-generation/runtime.js");
const provider_registry_js_1 = require("../media-understanding/provider-registry.js");
const runtime_js_2 = require("../media-understanding/runtime.js");
const image_ops_js_1 = require("../media/image-ops.js");
const mime_js_1 = require("../media/mime.js");
const store_js_2 = require("../media/store.js");
const memory_core_bundled_runtime_js_1 = require("../plugin-sdk/memory-core-bundled-runtime.js");
const memory_embedding_providers_js_1 = require("../plugins/memory-embedding-providers.js");
const runtime_js_3 = require("../runtime.js");
const provider_env_vars_js_1 = require("../secrets/provider-env-vars.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const links_js_1 = require("../terminal/links.js");
const theme_js_1 = require("../terminal/theme.js");
const provider_registry_js_2 = require("../tts/provider-registry.js");
const tts_js_1 = require("../tts/tts.js");
const runtime_js_4 = require("../video-generation/runtime.js");
const runtime_js_5 = require("../web-fetch/runtime.js");
const runtime_js_6 = require("../web-search/runtime.js");
const cli_utils_js_1 = require("./cli-utils.js");
const deps_js_1 = require("./deps.js");
const helpers_js_1 = require("./program/helpers.js");
const CAPABILITY_METADATA = [
    {
        id: "model.run",
        description: "Run a one-shot text inference turn through the agent runtime.",
        transports: ["local", "gateway"],
        flags: ["--prompt", "--model", "--local", "--gateway", "--json"],
        resultShape: "normalized payloads plus provider/model attribution",
    },
    {
        id: "model.list",
        description: "List known models from the model catalog.",
        transports: ["local"],
        flags: ["--json"],
        resultShape: "catalog entries",
    },
    {
        id: "model.inspect",
        description: "Inspect one model catalog entry.",
        transports: ["local"],
        flags: ["--model", "--json"],
        resultShape: "single catalog entry",
    },
    {
        id: "model.providers",
        description: "List model providers discovered from the catalog.",
        transports: ["local"],
        flags: ["--json"],
        resultShape: "provider ids with counts and defaults",
    },
    {
        id: "model.auth.login",
        description: "Run the existing provider auth login flow.",
        transports: ["local"],
        flags: ["--provider"],
        resultShape: "interactive auth result",
    },
    {
        id: "model.auth.logout",
        description: "Remove saved auth profiles for one provider.",
        transports: ["local"],
        flags: ["--provider", "--json"],
        resultShape: "removed profile ids",
    },
    {
        id: "model.auth.status",
        description: "Show configured model auth state.",
        transports: ["local"],
        flags: ["--json"],
        resultShape: "model status summary",
    },
    {
        id: "image.generate",
        description: "Generate raster images with configured image providers.",
        transports: ["local"],
        flags: [
            "--prompt",
            "--model",
            "--count",
            "--size",
            "--aspect-ratio",
            "--resolution",
            "--output",
            "--json",
        ],
        resultShape: "saved image files plus attempts",
    },
    {
        id: "image.edit",
        description: "Generate edited images from one or more input files.",
        transports: ["local"],
        flags: ["--file", "--prompt", "--model", "--output", "--json"],
        resultShape: "saved image files plus attempts",
    },
    {
        id: "image.describe",
        description: "Describe one image file through media-understanding providers.",
        transports: ["local"],
        flags: ["--file", "--prompt", "--model", "--json"],
        resultShape: "normalized text output",
    },
    {
        id: "image.describe-many",
        description: "Describe multiple image files independently.",
        transports: ["local"],
        flags: ["--file", "--prompt", "--model", "--json"],
        resultShape: "one text output per file",
    },
    {
        id: "image.providers",
        description: "List image generation providers.",
        transports: ["local"],
        flags: ["--json"],
        resultShape: "provider ids and defaults",
    },
    {
        id: "audio.transcribe",
        description: "Transcribe one audio file.",
        transports: ["local"],
        flags: ["--file", "--model", "--json"],
        resultShape: "normalized text output",
    },
    {
        id: "audio.providers",
        description: "List audio transcription providers.",
        transports: ["local"],
        flags: ["--json"],
        resultShape: "provider ids and capabilities",
    },
    {
        id: "tts.convert",
        description: "Convert text to speech.",
        transports: ["local", "gateway"],
        flags: [
            "--text",
            "--channel",
            "--voice",
            "--model",
            "--output",
            "--local",
            "--gateway",
            "--json",
        ],
        resultShape: "saved audio file plus attempts",
    },
    {
        id: "tts.voices",
        description: "List voices for a speech provider.",
        transports: ["local"],
        flags: ["--provider", "--json"],
        resultShape: "voice entries",
    },
    {
        id: "tts.providers",
        description: "List speech providers.",
        transports: ["local", "gateway"],
        flags: ["--local", "--gateway", "--json"],
        resultShape: "provider ids, configured state, models, voices",
    },
    {
        id: "tts.status",
        description: "Show gateway-managed TTS state.",
        transports: ["gateway"],
        flags: ["--gateway", "--json"],
        resultShape: "enabled/provider state",
    },
    {
        id: "tts.enable",
        description: "Enable TTS in prefs.",
        transports: ["local", "gateway"],
        flags: ["--local", "--gateway", "--json"],
        resultShape: "enabled state",
    },
    {
        id: "tts.disable",
        description: "Disable TTS in prefs.",
        transports: ["local", "gateway"],
        flags: ["--local", "--gateway", "--json"],
        resultShape: "enabled state",
    },
    {
        id: "tts.set-provider",
        description: "Set the active TTS provider.",
        transports: ["local", "gateway"],
        flags: ["--provider", "--local", "--gateway", "--json"],
        resultShape: "selected provider",
    },
    {
        id: "video.generate",
        description: "Generate video files with configured video providers.",
        transports: ["local"],
        flags: ["--prompt", "--model", "--output", "--json"],
        resultShape: "saved video files plus attempts",
    },
    {
        id: "video.describe",
        description: "Describe one video file through media-understanding providers.",
        transports: ["local"],
        flags: ["--file", "--model", "--json"],
        resultShape: "normalized text output",
    },
    {
        id: "video.providers",
        description: "List video generation and description providers.",
        transports: ["local"],
        flags: ["--json"],
        resultShape: "provider ids and defaults",
    },
    {
        id: "web.search",
        description: "Run provider-backed web search.",
        transports: ["local"],
        flags: ["--query", "--provider", "--limit", "--json"],
        resultShape: "search provider result",
    },
    {
        id: "web.fetch",
        description: "Fetch URL content through configured web fetch providers.",
        transports: ["local"],
        flags: ["--url", "--provider", "--format", "--json"],
        resultShape: "fetch provider result",
    },
    {
        id: "web.providers",
        description: "List web search and fetch providers.",
        transports: ["local"],
        flags: ["--json"],
        resultShape: "provider ids grouped by family",
    },
    {
        id: "embedding.create",
        description: "Create embeddings through embedding providers.",
        transports: ["local"],
        flags: ["--text", "--provider", "--model", "--json"],
        resultShape: "vectors with provider/model attribution",
    },
    {
        id: "embedding.providers",
        description: "List embedding providers.",
        transports: ["local"],
        flags: ["--json"],
        resultShape: "provider ids and default models",
    },
];
function findCapabilityMetadata(id) {
    return CAPABILITY_METADATA.find((entry) => entry.id === id);
}
function resolveTransport(opts) {
    if (opts.local && opts.gateway) {
        throw new Error("Pass only one of --local or --gateway.");
    }
    if (opts.local) {
        if (!opts.supported.includes("local")) {
            throw new Error("This command does not support --local.");
        }
        return "local";
    }
    if (opts.gateway) {
        if (!opts.supported.includes("gateway")) {
            throw new Error("This command does not support --gateway.");
        }
        return "gateway";
    }
    return opts.defaultTransport;
}
function emitJsonOrText(runtime, json, value, textFormatter) {
    if (json) {
        (0, runtime_js_3.writeRuntimeJson)(runtime, value);
        return;
    }
    runtime.log(textFormatter(value));
}
function formatEnvelopeForText(value) {
    const envelope = value;
    if (!envelope.ok) {
        return `${envelope.capability} failed: ${envelope.error ?? "unknown error"}`;
    }
    const lines = [
        `${envelope.capability} via ${envelope.transport}`,
        ...(envelope.provider ? [`provider: ${envelope.provider}`] : []),
        ...(envelope.model ? [`model: ${envelope.model}`] : []),
        `outputs: ${String(envelope.outputs.length)}`,
    ];
    for (const output of envelope.outputs) {
        const pathValue = typeof output.path === "string" ? output.path : undefined;
        const textValue = typeof output.text === "string" ? output.text : undefined;
        if (pathValue) {
            lines.push(pathValue);
        }
        else if (textValue) {
            lines.push(textValue);
        }
        else {
            lines.push(JSON.stringify(output));
        }
    }
    return lines.join("\n");
}
function providerSummaryText(value) {
    const providers = value;
    return providers.map((entry) => JSON.stringify(entry)).join("\n");
}
function hasOwnKeys(value) {
    return Boolean(value && typeof value === "object" && Object.keys(value).length > 0);
}
function resolveSelectedProviderFromModelRef(modelRef) {
    return resolveModelRefOverride(modelRef).provider;
}
function getAuthProfileIdsForProvider(cfg, providerId) {
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const store = (0, auth_profiles_js_1.loadAuthProfileStoreForRuntime)(agentDir);
    return (0, auth_profiles_js_1.listProfilesForProvider)(store, providerId);
}
function providerHasGenericConfig(params) {
    const modelsProviders = (params.cfg.models?.providers ?? {});
    const pluginEntries = (params.cfg.plugins?.entries ?? {});
    const ttsProviders = (params.cfg.messages?.tts?.providers ?? {});
    const envConfigured = (params.envVars ?? []).some((envVar) => Boolean(process.env[envVar]?.trim()));
    return (getAuthProfileIdsForProvider(params.cfg, params.providerId).length > 0 ||
        hasOwnKeys(modelsProviders[params.providerId]) ||
        hasOwnKeys(pluginEntries[params.providerId]?.config) ||
        hasOwnKeys(ttsProviders[params.providerId]) ||
        envConfigured);
}
async function writeOutputAsset(params) {
    if (!params.outputPath) {
        const saved = await (0, store_js_2.saveMediaBuffer)(params.buffer, params.mimeType, params.subdir, Number.MAX_SAFE_INTEGER, params.originalFilename);
        return { path: saved.path, mimeType: saved.contentType, size: saved.size };
    }
    const resolvedOutput = node_path_1.default.resolve(params.outputPath);
    const parsed = node_path_1.default.parse(resolvedOutput);
    const detectedMime = (await (0, mime_js_1.detectMime)({
        buffer: params.buffer,
        headerMime: params.mimeType,
    })) ?? params.mimeType;
    const requestedMime = (0, mime_js_1.normalizeMimeType)(await (0, mime_js_1.detectMime)({ filePath: resolvedOutput }));
    const detectedNormalized = (0, mime_js_1.normalizeMimeType)(detectedMime);
    const canonicalDetectedExt = (0, mime_js_1.extensionForMime)(detectedNormalized);
    const fallbackExt = parsed.ext || node_path_1.default.extname(params.originalFilename ?? "") || "";
    const ext = parsed.ext && requestedMime === detectedNormalized
        ? parsed.ext
        : (canonicalDetectedExt ?? fallbackExt);
    const filePath = params.outputCount <= 1
        ? node_path_1.default.join(parsed.dir, `${parsed.name}${ext}`)
        : node_path_1.default.join(parsed.dir, `${parsed.name}-${String(params.outputIndex + 1)}${ext}`);
    await promises_1.default.mkdir(node_path_1.default.dirname(filePath), { recursive: true });
    await promises_1.default.writeFile(filePath, params.buffer);
    return {
        path: filePath,
        mimeType: detectedNormalized ?? params.mimeType,
        size: params.buffer.byteLength,
    };
}
async function readInputFiles(files) {
    return await Promise.all(files.map(async (filePath) => ({
        path: node_path_1.default.resolve(filePath),
        buffer: await promises_1.default.readFile(node_path_1.default.resolve(filePath)),
    })));
}
function resolveModelRefOverride(raw) {
    const trimmed = raw?.trim();
    if (!trimmed) {
        return {};
    }
    const slash = trimmed.indexOf("/");
    if (slash <= 0 || slash === trimmed.length - 1) {
        return { model: trimmed };
    }
    return {
        provider: trimmed.slice(0, slash),
        model: trimmed.slice(slash + 1),
    };
}
function requireProviderModelOverride(raw) {
    const resolved = resolveModelRefOverride(raw);
    if (!raw?.trim()) {
        return undefined;
    }
    if (!resolved.provider || !resolved.model) {
        throw new Error("Model overrides must use the form <provider/model>.");
    }
    return {
        provider: resolved.provider,
        model: resolved.model,
    };
}
async function runModelRun(params) {
    const cfg = (0, config_js_1.loadConfig)();
    const agentId = (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    if (params.transport === "local") {
        const result = await (0, agent_command_js_1.agentCommand)({
            message: params.prompt,
            agentId,
            model: params.model,
            json: false,
        }, {
            ...runtime_js_3.defaultRuntime,
            log: () => { },
        }, (0, deps_js_1.createDefaultDeps)());
        return {
            ok: true,
            capability: "model.run",
            transport: "local",
            provider: result?.meta?.agentMeta?.provider,
            model: result?.meta?.agentMeta?.model,
            attempts: [],
            outputs: (result?.payloads ?? []).map((payload) => ({
                text: payload.text,
                mediaUrl: payload.mediaUrl,
                mediaUrls: payload.mediaUrls,
            })),
        };
    }
    const { provider, model } = resolveModelRefOverride(params.model);
    const response = await (0, call_js_1.callGateway)({
        method: "agent",
        params: {
            agentId,
            message: params.prompt,
            provider,
            model,
            idempotencyKey: (0, call_js_1.randomIdempotencyKey)(),
        },
        expectFinal: true,
        timeoutMs: 120000,
        clientName: client_info_js_1.GATEWAY_CLIENT_NAMES.CLI,
        mode: client_info_js_1.GATEWAY_CLIENT_MODES.CLI,
    });
    return {
        ok: true,
        capability: "model.run",
        transport: "gateway",
        provider: response?.result?.meta?.agentMeta?.provider,
        model: response?.result?.meta?.agentMeta?.model,
        attempts: [],
        outputs: (response?.result?.payloads ?? []).map((payload) => ({
            text: payload.text,
            mediaUrl: payload.mediaUrl,
            mediaUrls: payload.mediaUrls,
        })),
    };
}
async function buildModelProviders() {
    const cfg = (0, config_js_1.loadConfig)();
    const catalog = await (0, model_catalog_js_1.loadModelCatalog)({ config: cfg });
    const selectedProvider = resolveSelectedProviderFromModelRef((0, model_input_js_1.resolveAgentModelPrimaryValue)(cfg.agents?.defaults?.model));
    const grouped = new Map();
    for (const entry of catalog) {
        const current = grouped.get(entry.provider) ?? {
            provider: entry.provider,
            count: 0,
            defaults: [],
            available: true,
            configured: providerHasGenericConfig({ cfg, providerId: entry.provider }),
            selected: selectedProvider === entry.provider,
        };
        current.count += 1;
        if (current.defaults.length < 3) {
            current.defaults.push(entry.id);
        }
        grouped.set(entry.provider, current);
    }
    return [...grouped.values()].toSorted((a, b) => a.provider.localeCompare(b.provider));
}
async function runModelAuthStatus() {
    const captured = [];
    await (0, models_js_1.modelsStatusCommand)({ json: true }, {
        log: (...args) => captured.push(args.join(" ")),
        error: (message) => {
            throw message instanceof Error ? message : new Error(String(message));
        },
        exit: (code) => {
            throw new Error(`exit ${code}`);
        },
    });
    const raw = captured.find((line) => line.trim().startsWith("{"));
    return raw ? JSON.parse(raw) : {};
}
async function runModelAuthLogout(provider) {
    const cfg = (0, config_js_1.loadConfig)();
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const store = (0, auth_profiles_js_1.loadAuthProfileStoreForRuntime)(agentDir);
    const profileIds = (0, auth_profiles_js_1.listProfilesForProvider)(store, provider);
    const updated = await (0, store_js_1.updateAuthProfileStoreWithLock)({
        agentDir,
        updater: (nextStore) => {
            let changed = false;
            for (const profileId of profileIds) {
                if (nextStore.profiles[profileId]) {
                    delete nextStore.profiles[profileId];
                    changed = true;
                }
                if (nextStore.usageStats?.[profileId]) {
                    delete nextStore.usageStats[profileId];
                    changed = true;
                }
            }
            if (nextStore.order?.[provider]) {
                delete nextStore.order[provider];
                changed = true;
            }
            if (nextStore.lastGood?.[provider]) {
                delete nextStore.lastGood[provider];
                changed = true;
            }
            return changed;
        },
    });
    if (!updated) {
        throw new Error(`Failed to remove saved auth profiles for provider ${provider}.`);
    }
    return {
        provider,
        removedProfiles: profileIds,
    };
}
async function runImageGenerate(params) {
    const cfg = (0, config_js_1.loadConfig)();
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const inputImages = params.file && params.file.length > 0
        ? await Promise.all((await readInputFiles(params.file)).map(async (entry) => ({
            buffer: entry.buffer,
            fileName: node_path_1.default.basename(entry.path),
            mimeType: (await (0, mime_js_1.detectMime)({ buffer: entry.buffer, filePath: entry.path })) ?? "image/png",
        })))
        : undefined;
    const result = await (0, runtime_js_1.generateImage)({
        cfg,
        agentDir,
        prompt: params.prompt,
        modelOverride: params.model,
        count: params.count,
        size: params.size,
        aspectRatio: params.aspectRatio,
        resolution: params.resolution,
        inputImages,
    });
    const outputs = await Promise.all(result.images.map(async (image, index) => {
        const written = await writeOutputAsset({
            buffer: image.buffer,
            mimeType: image.mimeType,
            originalFilename: image.fileName,
            outputPath: params.output,
            outputIndex: index,
            outputCount: result.images.length,
            subdir: "generated",
        });
        const metadata = await (0, image_ops_js_1.getImageMetadata)(image.buffer).catch(() => undefined);
        return {
            ...written,
            width: metadata?.width,
            height: metadata?.height,
            revisedPrompt: image.revisedPrompt,
        };
    }));
    return {
        ok: true,
        capability: params.capability,
        transport: "local",
        provider: result.provider,
        model: result.model,
        attempts: result.attempts,
        outputs,
    };
}
async function runImageDescribe(params) {
    const cfg = (0, config_js_1.loadConfig)();
    const activeModel = requireProviderModelOverride(params.model);
    const outputs = await Promise.all(params.files.map(async (filePath) => {
        const result = await (0, runtime_js_2.describeImageFile)({
            filePath: node_path_1.default.resolve(filePath),
            cfg,
            activeModel,
        });
        if (!result.text) {
            throw new Error(`No description returned for image: ${node_path_1.default.resolve(filePath)}`);
        }
        return {
            path: node_path_1.default.resolve(filePath),
            text: result.text,
            provider: result.provider,
            model: result.model,
            kind: "image.description",
        };
    }));
    return {
        ok: true,
        capability: params.capability,
        transport: "local",
        provider: outputs[0]?.provider,
        model: outputs[0]?.model,
        attempts: [],
        outputs,
    };
}
async function runAudioTranscribe(params) {
    const cfg = (0, config_js_1.loadConfig)();
    const activeModel = requireProviderModelOverride(params.model);
    const result = await (0, runtime_js_2.transcribeAudioFile)({
        filePath: node_path_1.default.resolve(params.file),
        cfg,
        language: params.language,
        activeModel,
        prompt: params.prompt,
    });
    if (!result.text) {
        throw new Error(`No transcript returned for audio: ${node_path_1.default.resolve(params.file)}`);
    }
    return {
        ok: true,
        capability: "audio.transcribe",
        transport: "local",
        attempts: [],
        outputs: [{ path: node_path_1.default.resolve(params.file), text: result.text, kind: "audio.transcription" }],
    };
}
async function runVideoGenerate(params) {
    const cfg = (0, config_js_1.loadConfig)();
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const result = await (0, runtime_js_4.generateVideo)({
        cfg,
        agentDir,
        prompt: params.prompt,
        modelOverride: params.model,
    });
    const outputs = await Promise.all(result.videos.map(async (video, index) => {
        if (!video.buffer && !video.url) {
            throw new Error(`Video asset at index ${index} has neither buffer nor url`);
        }
        let videoBuffer = video.buffer;
        if (!videoBuffer && video.url) {
            const response = await fetch(video.url, { signal: AbortSignal.timeout(120000) });
            if (!response.ok) {
                throw new Error(`Failed to download video from ${video.url}: ${response.status}`);
            }
            if (params.output && response.body) {
                const { pipeline } = await Promise.resolve().then(() => __importStar(require("node:stream/promises")));
                const { Readable } = await Promise.resolve().then(() => __importStar(require("node:stream")));
                const { createWriteStream } = await Promise.resolve().then(() => __importStar(require("node:fs")));
                const mimeType = (0, mime_js_1.normalizeMimeType)(video.mimeType);
                const ext = (0, mime_js_1.extensionForMime)(mimeType) ||
                    node_path_1.default.extname(video.fileName ?? "") ||
                    node_path_1.default.extname(params.output ?? "");
                const resolvedOutput = node_path_1.default.resolve(params.output);
                const parsed = node_path_1.default.parse(resolvedOutput);
                const filePath = result.videos.length <= 1
                    ? node_path_1.default.join(parsed.dir, `${parsed.name}${ext}`)
                    : node_path_1.default.join(parsed.dir, `${parsed.name}-${String(index + 1)}${ext}`);
                await promises_1.default.mkdir(node_path_1.default.dirname(filePath), { recursive: true });
                await pipeline(Readable.fromWeb(response.body), createWriteStream(filePath));
                const stat = await promises_1.default.stat(filePath);
                return { path: filePath, mimeType: video.mimeType, size: stat.size };
            }
            videoBuffer = Buffer.from(await response.arrayBuffer());
        }
        return {
            ...(await writeOutputAsset({
                buffer: videoBuffer,
                mimeType: video.mimeType,
                originalFilename: video.fileName,
                outputPath: params.output,
                outputIndex: index,
                outputCount: result.videos.length,
                subdir: "generated",
            })),
        };
    }));
    return {
        ok: true,
        capability: "video.generate",
        transport: "local",
        provider: result.provider,
        model: result.model,
        attempts: result.attempts,
        outputs,
    };
}
async function runVideoDescribe(params) {
    const cfg = (0, config_js_1.loadConfig)();
    const activeModel = requireProviderModelOverride(params.model);
    const result = await (0, runtime_js_2.describeVideoFile)({
        filePath: node_path_1.default.resolve(params.file),
        cfg,
        activeModel,
    });
    if (!result.text) {
        throw new Error(`No description returned for video: ${node_path_1.default.resolve(params.file)}`);
    }
    return {
        ok: true,
        capability: "video.describe",
        transport: "local",
        provider: result.provider,
        model: result.model,
        attempts: [],
        outputs: [{ path: node_path_1.default.resolve(params.file), text: result.text, kind: "video.description" }],
    };
}
async function runTtsConvert(params) {
    if (params.transport === "gateway") {
        const gatewayConnection = (0, connection_details_js_1.buildGatewayConnectionDetailsWithResolvers)({ config: (0, config_js_1.loadConfig)() });
        const result = await (0, call_js_1.callGateway)({
            method: "tts.convert",
            params: {
                text: params.text,
                channel: params.channel,
                provider: (0, string_coerce_js_1.normalizeOptionalString)(params.provider),
                modelId: params.modelId,
                voiceId: params.voiceId,
            },
            timeoutMs: 120000,
        });
        let outputPath = result.audioPath;
        if (params.output && result.audioPath) {
            const gatewayHost = new URL(gatewayConnection.url).hostname;
            if (!(0, net_js_1.isLoopbackHost)(gatewayHost)) {
                throw new Error(`--output is not supported for remote gateway TTS yet (gateway target: ${gatewayConnection.url}).`);
            }
            const target = node_path_1.default.resolve(params.output);
            await promises_1.default.mkdir(node_path_1.default.dirname(target), { recursive: true });
            await promises_1.default.copyFile(result.audioPath, target);
            outputPath = target;
        }
        return {
            ok: true,
            capability: "tts.convert",
            transport: "gateway",
            provider: result.provider,
            attempts: [],
            outputs: [
                {
                    path: outputPath,
                    format: result.outputFormat,
                    voiceCompatible: result.voiceCompatible,
                },
            ],
        };
    }
    const cfg = (0, config_js_1.loadConfig)();
    const overrides = (0, tts_js_1.resolveExplicitTtsOverrides)({
        cfg,
        provider: params.provider,
        modelId: params.modelId,
        voiceId: params.voiceId,
    });
    const hasExplicitSelection = Boolean(overrides.provider ||
        (0, string_coerce_js_1.normalizeOptionalString)(params.modelId) ||
        (0, string_coerce_js_1.normalizeOptionalString)(params.voiceId));
    const result = await (0, tts_js_1.textToSpeech)({
        text: params.text,
        cfg,
        channel: params.channel,
        overrides,
        disableFallback: hasExplicitSelection,
    });
    if (!result.success || !result.audioPath) {
        throw new Error(result.error ?? "TTS conversion failed");
    }
    let outputPath = result.audioPath;
    if (params.output) {
        const target = node_path_1.default.resolve(params.output);
        await promises_1.default.mkdir(node_path_1.default.dirname(target), { recursive: true });
        await promises_1.default.copyFile(result.audioPath, target);
        outputPath = target;
    }
    return {
        ok: true,
        capability: "tts.convert",
        transport: "local",
        provider: result.provider,
        attempts: result.attempts ?? [],
        outputs: [
            {
                path: outputPath,
                format: result.outputFormat,
                voiceCompatible: result.voiceCompatible,
            },
        ],
    };
}
async function runTtsProviders(transport) {
    const cfg = (0, config_js_1.loadConfig)();
    if (transport === "gateway") {
        const payload = await (0, call_js_1.callGateway)({
            method: "tts.providers",
            timeoutMs: 30000,
        });
        return {
            ...payload,
            providers: (payload.providers ?? []).map((provider) => {
                const id = typeof provider.id === "string" ? provider.id : "";
                return {
                    available: true,
                    configured: typeof provider.configured === "boolean"
                        ? provider.configured
                        : providerHasGenericConfig({ cfg, providerId: id }),
                    selected: Boolean(id && payload.active === id),
                    ...provider,
                };
            }),
        };
    }
    const config = (0, tts_js_1.resolveTtsConfig)(cfg);
    const prefsPath = (0, tts_js_1.resolveTtsPrefsPath)(config);
    const active = (0, tts_js_1.getTtsProvider)(config, prefsPath);
    return {
        providers: (0, provider_registry_js_2.listSpeechProviders)(cfg).map((provider) => ({
            available: true,
            configured: active === provider.id || providerHasGenericConfig({ cfg, providerId: provider.id }),
            selected: active === provider.id,
            id: provider.id,
            name: provider.label,
            models: [...(provider.models ?? [])],
            voices: [...(provider.voices ?? [])],
        })),
        active,
    };
}
async function runTtsVoices(providerRaw) {
    const cfg = (0, config_js_1.loadConfig)();
    const config = (0, tts_js_1.resolveTtsConfig)(cfg);
    const prefsPath = (0, tts_js_1.resolveTtsPrefsPath)(config);
    const provider = (0, string_coerce_js_1.normalizeOptionalString)(providerRaw) || (0, tts_js_1.getTtsProvider)(config, prefsPath);
    return await (0, tts_js_1.listSpeechVoices)({
        provider,
        cfg,
        config,
    });
}
async function runTtsStateMutation(params) {
    if (params.transport === "gateway") {
        const method = params.capability === "tts.enable"
            ? "tts.enable"
            : params.capability === "tts.disable"
                ? "tts.disable"
                : "tts.setProvider";
        const payload = await (0, call_js_1.callGateway)({
            method,
            params: params.provider ? { provider: params.provider } : undefined,
            timeoutMs: 30000,
        });
        return payload;
    }
    const cfg = (0, config_js_1.loadConfig)();
    const config = (0, tts_js_1.resolveTtsConfig)(cfg);
    const prefsPath = (0, tts_js_1.resolveTtsPrefsPath)(config);
    if (params.capability === "tts.enable") {
        (0, tts_js_1.setTtsEnabled)(prefsPath, true);
        return { enabled: true };
    }
    if (params.capability === "tts.disable") {
        (0, tts_js_1.setTtsEnabled)(prefsPath, false);
        return { enabled: false };
    }
    if (!params.provider) {
        throw new Error("--provider is required");
    }
    const provider = (0, provider_registry_js_2.canonicalizeSpeechProviderId)(params.provider, cfg);
    if (!provider) {
        throw new Error(`Unknown speech provider: ${params.provider}`);
    }
    (0, tts_js_1.setTtsProvider)(prefsPath, provider);
    return { provider };
}
async function runWebSearchCommand(params) {
    const cfg = (0, config_js_1.loadConfig)();
    const result = await (0, runtime_js_6.runWebSearch)({
        config: cfg,
        providerId: params.provider,
        args: {
            query: params.query,
            count: params.limit,
            limit: params.limit,
        },
    });
    return {
        ok: true,
        capability: "web.search",
        transport: "local",
        provider: result.provider,
        attempts: [],
        outputs: [{ result: result.result }],
    };
}
async function runWebFetchCommand(params) {
    const cfg = (0, config_js_1.loadConfig)();
    const resolved = (0, runtime_js_5.resolveWebFetchDefinition)({
        config: cfg,
        providerId: params.provider,
    });
    if (!resolved) {
        throw new Error("web.fetch is disabled or no provider is available.");
    }
    const result = await resolved.definition.execute({
        url: params.url,
        format: params.format,
    });
    return {
        ok: true,
        capability: "web.fetch",
        transport: "local",
        provider: resolved.provider.id,
        attempts: [],
        outputs: [{ result }],
    };
}
async function runMemoryEmbeddingCreate(params) {
    ensureMemoryEmbeddingProvidersRegistered();
    const cfg = (0, config_js_1.loadConfig)();
    const modelRef = resolveModelRefOverride(params.model);
    const requestedProvider = (0, string_coerce_js_1.normalizeOptionalString)(params.provider) || modelRef.provider || "auto";
    const result = await (0, memory_core_bundled_runtime_js_1.createEmbeddingProvider)({
        config: cfg,
        agentDir: (0, agent_scope_js_1.resolveAgentDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg)),
        provider: requestedProvider,
        fallback: "none",
        model: modelRef.model ?? "",
    });
    if (!result.provider) {
        throw new Error(result.providerUnavailableReason ?? "No embedding provider available.");
    }
    const embeddings = await result.provider.embedBatch(params.texts);
    return {
        ok: true,
        capability: "embedding.create",
        transport: "local",
        provider: result.provider.id,
        model: result.provider.model,
        attempts: result.fallbackFrom
            ? [{ provider: result.fallbackFrom, outcome: "failed", error: result.fallbackReason }]
            : [],
        outputs: embeddings.map((embedding, index) => ({
            text: params.texts[index],
            embedding,
            dimensions: embedding.length,
        })),
    };
}
function ensureMemoryEmbeddingProvidersRegistered() {
    if ((0, memory_embedding_providers_js_1.listMemoryEmbeddingProviders)().length > 0) {
        return;
    }
    (0, memory_core_bundled_runtime_js_1.registerBuiltInMemoryEmbeddingProviders)({
        registerMemoryEmbeddingProvider: memory_embedding_providers_js_1.registerMemoryEmbeddingProvider,
    });
}
function registerCapabilityListAndInspect(capability) {
    capability
        .command("list")
        .description("List canonical capability ids and supported transports")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const result = CAPABILITY_METADATA.map((entry) => ({
                id: entry.id,
                transports: entry.transports,
                description: entry.description,
            }));
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, providerSummaryText);
        });
    });
    capability
        .command("inspect")
        .description("Inspect one canonical capability id")
        .requiredOption("--name <capability>", "Capability id")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const entry = findCapabilityMetadata(String(opts.name));
            if (!entry) {
                throw new Error(`Unknown capability: ${String(opts.name)}`);
            }
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), entry, (value) => JSON.stringify(value, null, 2));
        });
    });
}
function registerCapabilityCli(program) {
    const capability = program
        .command("infer")
        .alias("capability")
        .description("Run provider-backed inference commands through a stable CLI surface")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/infer", "docs.openclaw.ai/cli/infer")}\n`);
    registerCapabilityListAndInspect(capability);
    const model = capability
        .command("model")
        .description("Text inference and model catalog commands");
    model
        .command("run")
        .description("Run a one-shot model turn")
        .requiredOption("--prompt <text>", "Prompt text")
        .option("--model <provider/model>", "Model override")
        .option("--local", "Force local execution", false)
        .option("--gateway", "Force gateway execution", false)
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const transport = resolveTransport({
                local: Boolean(opts.local),
                gateway: Boolean(opts.gateway),
                supported: ["local", "gateway"],
                defaultTransport: "local",
            });
            const result = await runModelRun({
                prompt: String(opts.prompt),
                model: opts.model,
                transport,
            });
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, formatEnvelopeForText);
        });
    });
    model
        .command("list")
        .description("List known models")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const result = await (0, model_catalog_js_1.loadModelCatalog)({ config: (0, config_js_1.loadConfig)() });
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, providerSummaryText);
        });
    });
    model
        .command("inspect")
        .description("Inspect one model catalog entry")
        .requiredOption("--model <provider/model>", "Model id")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const target = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(opts.model) ?? "";
            const catalog = await (0, model_catalog_js_1.loadModelCatalog)({ config: (0, config_js_1.loadConfig)() });
            const entry = catalog.find((candidate) => `${candidate.provider}/${candidate.id}` === target) ??
                catalog.find((candidate) => candidate.id === target);
            if (!entry) {
                throw new Error(`Model not found: ${target}`);
            }
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), entry, (value) => JSON.stringify(value, null, 2));
        });
    });
    model
        .command("providers")
        .description("List model providers from the catalog")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const result = await buildModelProviders();
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, providerSummaryText);
        });
    });
    const modelAuth = model.command("auth").description("Provider auth helpers");
    modelAuth
        .command("login")
        .description("Run provider auth login")
        .requiredOption("--provider <id>", "Provider id")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            await (0, models_js_1.modelsAuthLoginCommand)({ provider: String(opts.provider) }, runtime_js_3.defaultRuntime);
        });
    });
    modelAuth
        .command("logout")
        .description("Remove saved auth profiles for one provider")
        .requiredOption("--provider <id>", "Provider id")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const result = await runModelAuthLogout(String(opts.provider));
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, (value) => JSON.stringify(value, null, 2));
        });
    });
    modelAuth
        .command("status")
        .description("Show configured auth state")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const result = await runModelAuthStatus();
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, (value) => JSON.stringify(value, null, 2));
        });
    });
    const image = capability.command("image").description("Image generation and description");
    image
        .command("generate")
        .description("Generate images")
        .requiredOption("--prompt <text>", "Prompt text")
        .option("--model <provider/model>", "Model override")
        .option("--count <n>", "Number of images")
        .option("--size <size>", "Size hint like 1024x1024")
        .option("--aspect-ratio <ratio>", "Aspect ratio hint like 16:9")
        .option("--resolution <value>", "Resolution hint: 1K, 2K, or 4K")
        .option("--output <path>", "Output path")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const result = await runImageGenerate({
                capability: "image.generate",
                prompt: String(opts.prompt),
                model: opts.model,
                count: opts.count ? Number.parseInt(String(opts.count), 10) : undefined,
                size: opts.size,
                aspectRatio: opts.aspectRatio,
                resolution: opts.resolution,
                output: opts.output,
            });
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, formatEnvelopeForText);
        });
    });
    image
        .command("edit")
        .description("Edit images with one or more input files")
        .requiredOption("--file <path>", "Input file", helpers_js_1.collectOption, [])
        .requiredOption("--prompt <text>", "Prompt text")
        .option("--model <provider/model>", "Model override")
        .option("--output <path>", "Output path")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const files = Array.isArray(opts.file) ? opts.file : [String(opts.file)];
            const result = await runImageGenerate({
                capability: "image.edit",
                prompt: String(opts.prompt),
                model: opts.model,
                file: files,
                output: opts.output,
            });
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, formatEnvelopeForText);
        });
    });
    image
        .command("describe")
        .description("Describe one image file")
        .requiredOption("--file <path>", "Image file")
        .option("--model <provider/model>", "Model override")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const result = await runImageDescribe({
                capability: "image.describe",
                files: [String(opts.file)],
                model: opts.model,
            });
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, formatEnvelopeForText);
        });
    });
    image
        .command("describe-many")
        .description("Describe multiple image files")
        .requiredOption("--file <path>", "Image file", helpers_js_1.collectOption, [])
        .option("--model <provider/model>", "Model override")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const result = await runImageDescribe({
                capability: "image.describe-many",
                files: opts.file,
                model: opts.model,
            });
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, formatEnvelopeForText);
        });
    });
    image
        .command("providers")
        .description("List image generation providers")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const cfg = (0, config_js_1.loadConfig)();
            const selectedProvider = resolveSelectedProviderFromModelRef((0, model_input_js_1.resolveAgentModelPrimaryValue)(cfg.agents?.defaults?.imageGenerationModel));
            const result = (0, runtime_js_1.listRuntimeImageGenerationProviders)({ config: cfg }).map((provider) => ({
                available: true,
                configured: selectedProvider === provider.id ||
                    providerHasGenericConfig({ cfg, providerId: provider.id }),
                selected: selectedProvider === provider.id,
                id: provider.id,
                label: provider.label,
                defaultModel: provider.defaultModel,
                models: provider.models ?? [],
                capabilities: provider.capabilities,
            }));
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, providerSummaryText);
        });
    });
    const audio = capability.command("audio").description("Audio transcription");
    audio
        .command("transcribe")
        .description("Transcribe one audio file")
        .requiredOption("--file <path>", "Audio file")
        .option("--language <code>", "Language hint")
        .option("--prompt <text>", "Prompt hint")
        .option("--model <provider/model>", "Model override")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const result = await runAudioTranscribe({
                file: String(opts.file),
                language: opts.language,
                model: opts.model,
                prompt: opts.prompt,
            });
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, formatEnvelopeForText);
        });
    });
    audio
        .command("providers")
        .description("List audio transcription providers")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const cfg = (0, config_js_1.loadConfig)();
            const providers = [...(0, provider_registry_js_1.buildMediaUnderstandingRegistry)(undefined, cfg).values()]
                .filter((provider) => provider.capabilities?.includes("audio"))
                .map((provider) => ({
                available: true,
                configured: providerHasGenericConfig({
                    cfg,
                    providerId: provider.id,
                    envVars: (0, provider_env_vars_js_1.getProviderEnvVars)(provider.id, {
                        config: cfg,
                        includeUntrustedWorkspacePlugins: false,
                    }),
                }),
                selected: false,
                id: provider.id,
                capabilities: provider.capabilities,
                defaultModels: provider.defaultModels,
            }));
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), providers, providerSummaryText);
        });
    });
    const tts = capability.command("tts").description("Text to speech");
    tts
        .command("convert")
        .description("Convert text to speech")
        .requiredOption("--text <text>", "Input text")
        .option("--channel <id>", "Channel hint")
        .option("--voice <id>", "Voice hint")
        .option("--model <provider/model>", "Model override")
        .option("--output <path>", "Output path")
        .option("--local", "Force local execution", false)
        .option("--gateway", "Force gateway execution", false)
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const transport = resolveTransport({
                local: Boolean(opts.local),
                gateway: Boolean(opts.gateway),
                supported: ["local", "gateway"],
                defaultTransport: "local",
            });
            const modelRef = resolveModelRefOverride(opts.model);
            if (opts.model && !modelRef.provider) {
                throw new Error("TTS model overrides must use the form <provider/model>.");
            }
            const result = await runTtsConvert({
                text: String(opts.text),
                channel: opts.channel,
                provider: modelRef.provider,
                modelId: modelRef.provider ? modelRef.model : undefined,
                voiceId: opts.voice,
                output: opts.output,
                transport,
            });
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, formatEnvelopeForText);
        });
    });
    tts
        .command("voices")
        .description("List voices for a TTS provider")
        .option("--provider <id>", "Speech provider id")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const voices = await runTtsVoices(opts.provider);
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), voices, providerSummaryText);
        });
    });
    tts
        .command("providers")
        .description("List speech providers")
        .option("--local", "Force local execution", false)
        .option("--gateway", "Force gateway execution", false)
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const transport = resolveTransport({
                local: Boolean(opts.local),
                gateway: Boolean(opts.gateway),
                supported: ["local", "gateway"],
                defaultTransport: "local",
            });
            const result = await runTtsProviders(transport);
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, (value) => JSON.stringify(value, null, 2));
        });
    });
    tts
        .command("status")
        .description("Show TTS status")
        .option("--gateway", "Force gateway execution", false)
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const transport = resolveTransport({
                gateway: Boolean(opts.gateway),
                supported: ["gateway"],
                defaultTransport: "gateway",
            });
            const result = await (0, call_js_1.callGateway)({
                method: "tts.status",
                timeoutMs: 30000,
            });
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), { transport, ...result }, (value) => JSON.stringify(value, null, 2));
        });
    });
    for (const [commandName, capabilityId] of [
        ["enable", "tts.enable"],
        ["disable", "tts.disable"],
    ]) {
        tts
            .command(commandName)
            .description(`${commandName === "enable" ? "Enable" : "Disable"} TTS`)
            .option("--local", "Force local execution", false)
            .option("--gateway", "Force gateway execution", false)
            .option("--json", "Output JSON", false)
            .action(async (opts) => {
            await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
                const transport = resolveTransport({
                    local: Boolean(opts.local),
                    gateway: Boolean(opts.gateway),
                    supported: ["local", "gateway"],
                    defaultTransport: "gateway",
                });
                const result = await runTtsStateMutation({
                    capability: capabilityId,
                    transport,
                });
                emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, (value) => JSON.stringify(value, null, 2));
            });
        });
    }
    tts
        .command("set-provider")
        .description("Set the active TTS provider")
        .requiredOption("--provider <id>", "Speech provider id")
        .option("--local", "Force local execution", false)
        .option("--gateway", "Force gateway execution", false)
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const transport = resolveTransport({
                local: Boolean(opts.local),
                gateway: Boolean(opts.gateway),
                supported: ["local", "gateway"],
                defaultTransport: "gateway",
            });
            const result = await runTtsStateMutation({
                capability: "tts.set-provider",
                provider: String(opts.provider),
                transport,
            });
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, (value) => JSON.stringify(value, null, 2));
        });
    });
    const video = capability.command("video").description("Video generation and description");
    video
        .command("generate")
        .description("Generate video")
        .requiredOption("--prompt <text>", "Prompt text")
        .option("--model <provider/model>", "Model override")
        .option("--output <path>", "Output path")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const result = await runVideoGenerate({
                prompt: String(opts.prompt),
                model: opts.model,
                output: opts.output,
            });
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, formatEnvelopeForText);
        });
    });
    video
        .command("describe")
        .description("Describe one video file")
        .requiredOption("--file <path>", "Video file")
        .option("--model <provider/model>", "Model override")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const result = await runVideoDescribe({
                file: String(opts.file),
                model: opts.model,
            });
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, formatEnvelopeForText);
        });
    });
    video
        .command("providers")
        .description("List video generation and description providers")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const cfg = (0, config_js_1.loadConfig)();
            const selectedGenerationProvider = resolveSelectedProviderFromModelRef((0, model_input_js_1.resolveAgentModelPrimaryValue)(cfg.agents?.defaults?.videoGenerationModel));
            const result = {
                generation: (0, runtime_js_4.listRuntimeVideoGenerationProviders)({ config: cfg }).map((provider) => ({
                    available: true,
                    configured: selectedGenerationProvider === provider.id ||
                        providerHasGenericConfig({ cfg, providerId: provider.id }),
                    selected: selectedGenerationProvider === provider.id,
                    id: provider.id,
                    label: provider.label,
                    defaultModel: provider.defaultModel,
                    models: provider.models ?? [],
                    capabilities: provider.capabilities,
                })),
                description: [...(0, provider_registry_js_1.buildMediaUnderstandingRegistry)(undefined, cfg).values()]
                    .filter((provider) => provider.capabilities?.includes("video"))
                    .map((provider) => ({
                    available: true,
                    configured: providerHasGenericConfig({ cfg, providerId: provider.id }),
                    selected: false,
                    id: provider.id,
                    capabilities: provider.capabilities,
                    defaultModels: provider.defaultModels,
                })),
            };
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, (value) => JSON.stringify(value, null, 2));
        });
    });
    const web = capability.command("web").description("Web capabilities");
    web
        .command("search")
        .description("Run web search")
        .requiredOption("--query <text>", "Search query")
        .option("--provider <id>", "Provider id")
        .option("--limit <n>", "Result limit")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const result = await runWebSearchCommand({
                query: String(opts.query),
                provider: opts.provider,
                limit: opts.limit ? Number.parseInt(String(opts.limit), 10) : undefined,
            });
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, formatEnvelopeForText);
        });
    });
    web
        .command("fetch")
        .description("Fetch one URL")
        .requiredOption("--url <url>", "URL")
        .option("--provider <id>", "Provider id")
        .option("--format <format>", "Format hint")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const result = await runWebFetchCommand({
                url: String(opts.url),
                provider: opts.provider,
                format: opts.format,
            });
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, formatEnvelopeForText);
        });
    });
    web
        .command("providers")
        .description("List web providers")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const cfg = (0, config_js_1.loadConfig)();
            const selectedSearchProvider = typeof cfg.tools?.web?.search?.provider === "string"
                ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(cfg.tools.web.search.provider)
                : "";
            const selectedFetchProvider = typeof cfg.tools?.web?.fetch?.provider === "string"
                ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(cfg.tools.web.fetch.provider)
                : "";
            const result = {
                search: (0, runtime_js_6.listWebSearchProviders)({ config: cfg }).map((provider) => ({
                    available: true,
                    configured: (0, runtime_js_6.isWebSearchProviderConfigured)({ provider, config: cfg }),
                    selected: provider.id === selectedSearchProvider,
                    id: provider.id,
                    envVars: provider.envVars,
                })),
                fetch: (0, runtime_js_5.listWebFetchProviders)({ config: cfg }).map((provider) => ({
                    available: true,
                    configured: (0, runtime_js_5.isWebFetchProviderConfigured)({ provider, config: cfg }),
                    selected: provider.id === selectedFetchProvider,
                    id: provider.id,
                    envVars: provider.envVars,
                })),
            };
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, (value) => JSON.stringify(value, null, 2));
        });
    });
    const embedding = capability.command("embedding").description("Embedding providers");
    embedding
        .command("create")
        .description("Create embeddings")
        .requiredOption("--text <text>", "Input text", helpers_js_1.collectOption, [])
        .option("--provider <id>", "Provider id")
        .option("--model <provider/model>", "Model override")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            const result = await runMemoryEmbeddingCreate({
                texts: opts.text,
                provider: opts.provider,
                model: opts.model,
            });
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, formatEnvelopeForText);
        });
    });
    embedding
        .command("providers")
        .description("List embedding providers")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_3.defaultRuntime, async () => {
            ensureMemoryEmbeddingProvidersRegistered();
            const cfg = (0, config_js_1.loadConfig)();
            const agentId = (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
            const resolvedMemory = (0, memory_search_js_1.resolveMemorySearchConfig)(cfg, agentId);
            const selectedProvider = resolvedMemory?.provider && resolvedMemory.provider !== "auto"
                ? resolvedMemory.provider
                : undefined;
            const autoSelectedProvider = resolvedMemory?.provider === "auto"
                ? (await (0, memory_core_bundled_runtime_js_1.createEmbeddingProvider)({
                    config: cfg,
                    agentDir: (0, agent_scope_js_1.resolveAgentDir)(cfg, agentId),
                    provider: "auto",
                    fallback: "none",
                    model: resolvedMemory.model,
                    local: resolvedMemory.local,
                    remote: resolvedMemory.remote,
                    outputDimensionality: resolvedMemory.outputDimensionality,
                }).catch(() => ({ provider: null })))?.provider?.id
                : undefined;
            const result = (0, memory_embedding_providers_js_1.listMemoryEmbeddingProviders)().map((provider) => ({
                available: true,
                configured: provider.id === selectedProvider ||
                    provider.id === autoSelectedProvider ||
                    providerHasGenericConfig({
                        cfg,
                        providerId: provider.id,
                    }),
                selected: provider.id === selectedProvider || provider.id === autoSelectedProvider,
                id: provider.id,
                defaultModel: provider.defaultModel,
                transport: provider.transport,
                autoSelectPriority: provider.autoSelectPriority,
            }));
            emitJsonOrText(runtime_js_3.defaultRuntime, Boolean(opts.json), result, providerSummaryText);
        });
    });
}
