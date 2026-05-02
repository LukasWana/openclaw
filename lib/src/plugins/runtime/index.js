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
Object.defineProperty(exports, "__esModule", { value: true });
exports.setGatewaySubagentRuntime = setGatewaySubagentRuntime;
exports.clearGatewaySubagentRuntime = clearGatewaySubagentRuntime;
exports.createPluginRuntime = createPluginRuntime;
const paths_js_1 = require("../../config/paths.js");
const runtime_js_1 = require("../../image-generation/runtime.js");
const runtime_js_2 = require("../../music-generation/runtime.js");
const error_runtime_js_1 = require("../../plugin-sdk/error-runtime.js");
const global_singleton_js_1 = require("../../shared/global-singleton.js");
const lazy_runtime_js_1 = require("../../shared/lazy-runtime.js");
const version_js_1 = require("../../version.js");
const runtime_js_3 = require("../../video-generation/runtime.js");
const runtime_js_4 = require("../../web-search/runtime.js");
const runtime_agent_js_1 = require("./runtime-agent.js");
const runtime_cache_js_1 = require("./runtime-cache.js");
const runtime_channel_js_1 = require("./runtime-channel.js");
const runtime_config_js_1 = require("./runtime-config.js");
const runtime_events_js_1 = require("./runtime-events.js");
const runtime_logging_js_1 = require("./runtime-logging.js");
const runtime_media_js_1 = require("./runtime-media.js");
const runtime_system_js_1 = require("./runtime-system.js");
const runtime_taskflow_js_1 = require("./runtime-taskflow.js");
const runtime_tasks_js_1 = require("./runtime-tasks.js");
const loadTtsRuntime = (0, lazy_runtime_js_1.createLazyRuntimeModule)(() => Promise.resolve().then(() => __importStar(require("../../tts/tts.js"))));
const loadMediaUnderstandingRuntime = (0, lazy_runtime_js_1.createLazyRuntimeModule)(() => Promise.resolve().then(() => __importStar(require("../../media-understanding/runtime.js"))));
const loadModelAuthRuntime = (0, lazy_runtime_js_1.createLazyRuntimeModule)(() => Promise.resolve().then(() => __importStar(require("./runtime-model-auth.runtime.js"))));
function createRuntimeTts() {
    const bindTtsRuntime = (0, lazy_runtime_js_1.createLazyRuntimeMethodBinder)(loadTtsRuntime);
    return {
        textToSpeech: bindTtsRuntime((runtime) => runtime.textToSpeech),
        textToSpeechTelephony: bindTtsRuntime((runtime) => runtime.textToSpeechTelephony),
        listVoices: bindTtsRuntime((runtime) => runtime.listSpeechVoices),
    };
}
function createRuntimeMediaUnderstandingFacade() {
    const bindMediaUnderstandingRuntime = (0, lazy_runtime_js_1.createLazyRuntimeMethodBinder)(loadMediaUnderstandingRuntime);
    return {
        runFile: bindMediaUnderstandingRuntime((runtime) => runtime.runMediaUnderstandingFile),
        describeImageFile: bindMediaUnderstandingRuntime((runtime) => runtime.describeImageFile),
        describeImageFileWithModel: bindMediaUnderstandingRuntime((runtime) => runtime.describeImageFileWithModel),
        describeVideoFile: bindMediaUnderstandingRuntime((runtime) => runtime.describeVideoFile),
        transcribeAudioFile: bindMediaUnderstandingRuntime((runtime) => runtime.transcribeAudioFile),
    };
}
function createRuntimeImageGeneration() {
    return {
        generate: (params) => (0, runtime_js_1.generateImage)(params),
        listProviders: (params) => (0, runtime_js_1.listRuntimeImageGenerationProviders)(params),
    };
}
function createRuntimeVideoGeneration() {
    return {
        generate: (params) => (0, runtime_js_3.generateVideo)(params),
        listProviders: (params) => (0, runtime_js_3.listRuntimeVideoGenerationProviders)(params),
    };
}
function createRuntimeMusicGeneration() {
    return {
        generate: (params) => (0, runtime_js_2.generateMusic)(params),
        listProviders: (params) => (0, runtime_js_2.listRuntimeMusicGenerationProviders)(params),
    };
}
function createRuntimeModelAuth() {
    const getApiKeyForModel = (0, lazy_runtime_js_1.createLazyRuntimeMethod)(loadModelAuthRuntime, (runtime) => runtime.getApiKeyForModel);
    const getRuntimeAuthForModel = (0, lazy_runtime_js_1.createLazyRuntimeMethod)(loadModelAuthRuntime, (runtime) => runtime.getRuntimeAuthForModel);
    const resolveApiKeyForProvider = (0, lazy_runtime_js_1.createLazyRuntimeMethod)(loadModelAuthRuntime, (runtime) => runtime.resolveApiKeyForProvider);
    return {
        getApiKeyForModel: (params) => getApiKeyForModel({
            model: params.model,
            cfg: params.cfg,
        }),
        getRuntimeAuthForModel: (params) => getRuntimeAuthForModel({
            model: params.model,
            cfg: params.cfg,
            workspaceDir: params.workspaceDir,
        }),
        resolveApiKeyForProvider: (params) => resolveApiKeyForProvider({
            provider: params.provider,
            cfg: params.cfg,
        }),
    };
}
function createUnavailableSubagentRuntime() {
    const unavailable = () => {
        throw new error_runtime_js_1.RequestScopedSubagentRuntimeError();
    };
    return {
        run: unavailable,
        waitForRun: unavailable,
        getSessionMessages: unavailable,
        getSession: unavailable,
        deleteSession: unavailable,
    };
}
// ── Process-global gateway subagent runtime ─────────────────────────
// The gateway creates a real subagent runtime during startup, but gateway-owned
// plugin registries may be loaded (and cached) before the gateway path runs.
// A process-global holder lets explicitly gateway-bindable runtimes resolve the
// active gateway subagent dynamically without changing the default behavior for
// ordinary plugin runtimes.
const GATEWAY_SUBAGENT_SYMBOL = Symbol.for("openclaw.plugin.gatewaySubagentRuntime");
const gatewaySubagentState = (0, global_singleton_js_1.resolveGlobalSingleton)(GATEWAY_SUBAGENT_SYMBOL, () => ({
    subagent: undefined,
}));
/**
 * Set the process-global gateway subagent runtime.
 * Called during gateway startup so that gateway-bindable plugin runtimes can
 * resolve subagent methods dynamically even when their registry was cached
 * before the gateway finished loading plugins.
 */
function setGatewaySubagentRuntime(subagent) {
    gatewaySubagentState.subagent = subagent;
}
/**
 * Reset the process-global gateway subagent runtime.
 * Used by tests to avoid leaking gateway state across module reloads.
 */
function clearGatewaySubagentRuntime() {
    gatewaySubagentState.subagent = undefined;
}
/**
 * Create a late-binding subagent that resolves to:
 * 1. An explicitly provided subagent (from runtimeOptions), OR
 * 2. The process-global gateway subagent when the caller explicitly opts in, OR
 * 3. The unavailable fallback (throws with a clear error message).
 */
function createLateBindingSubagent(explicit, allowGatewaySubagentBinding = false) {
    if (explicit) {
        return explicit;
    }
    const unavailable = createUnavailableSubagentRuntime();
    if (!allowGatewaySubagentBinding) {
        return unavailable;
    }
    return new Proxy(unavailable, {
        get(_target, prop, _receiver) {
            const resolved = gatewaySubagentState.subagent ?? unavailable;
            return Reflect.get(resolved, prop, resolved);
        },
    });
}
function createPluginRuntime(_options = {}) {
    const mediaUnderstanding = createRuntimeMediaUnderstandingFacade();
    const taskFlow = (0, runtime_taskflow_js_1.createRuntimeTaskFlow)();
    const tasks = (0, runtime_tasks_js_1.createRuntimeTasks)({
        legacyTaskFlow: taskFlow,
    });
    const runtime = {
        // Sourced from the shared OpenClaw version resolver (#52899) so plugins
        // always see the same version the CLI reports, avoiding API-version drift.
        version: version_js_1.VERSION,
        config: (0, runtime_config_js_1.createRuntimeConfig)(),
        agent: (0, runtime_agent_js_1.createRuntimeAgent)(),
        subagent: createLateBindingSubagent(_options.subagent, _options.allowGatewaySubagentBinding === true),
        system: (0, runtime_system_js_1.createRuntimeSystem)(),
        media: (0, runtime_media_js_1.createRuntimeMedia)(),
        webSearch: {
            listProviders: runtime_js_4.listWebSearchProviders,
            search: runtime_js_4.runWebSearch,
        },
        channel: (0, runtime_channel_js_1.createRuntimeChannel)(),
        events: (0, runtime_events_js_1.createRuntimeEvents)(),
        logging: (0, runtime_logging_js_1.createRuntimeLogging)(),
        state: { resolveStateDir: paths_js_1.resolveStateDir },
        tasks,
        taskFlow,
    };
    (0, runtime_cache_js_1.defineCachedValue)(runtime, "tts", createRuntimeTts);
    (0, runtime_cache_js_1.defineCachedValue)(runtime, "mediaUnderstanding", () => mediaUnderstanding);
    (0, runtime_cache_js_1.defineCachedValue)(runtime, "stt", () => ({
        transcribeAudioFile: mediaUnderstanding.transcribeAudioFile,
    }));
    (0, runtime_cache_js_1.defineCachedValue)(runtime, "modelAuth", createRuntimeModelAuth);
    (0, runtime_cache_js_1.defineCachedValue)(runtime, "imageGeneration", createRuntimeImageGeneration);
    (0, runtime_cache_js_1.defineCachedValue)(runtime, "videoGeneration", createRuntimeVideoGeneration);
    (0, runtime_cache_js_1.defineCachedValue)(runtime, "musicGeneration", createRuntimeMusicGeneration);
    return runtime;
}
