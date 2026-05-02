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
exports.createRuntimeAgent = createRuntimeAgent;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const defaults_js_1 = require("../../agents/defaults.js");
const identity_js_1 = require("../../agents/identity.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const timeout_js_1 = require("../../agents/timeout.js");
const workspace_js_1 = require("../../agents/workspace.js");
const paths_js_1 = require("../../config/sessions/paths.js");
const store_js_1 = require("../../config/sessions/store.js");
const lazy_runtime_js_1 = require("../../shared/lazy-runtime.js");
const runtime_cache_js_1 = require("./runtime-cache.js");
const loadEmbeddedPiRuntime = (0, lazy_runtime_js_1.createLazyRuntimeModule)(() => Promise.resolve().then(() => __importStar(require("./runtime-embedded-pi.runtime.js"))));
function createRuntimeAgent() {
    const agentRuntime = {
        defaults: {
            model: defaults_js_1.DEFAULT_MODEL,
            provider: defaults_js_1.DEFAULT_PROVIDER,
        },
        resolveAgentDir: agent_scope_js_1.resolveAgentDir,
        resolveAgentWorkspaceDir: agent_scope_js_1.resolveAgentWorkspaceDir,
        resolveAgentIdentity: identity_js_1.resolveAgentIdentity,
        resolveThinkingDefault: model_selection_js_1.resolveThinkingDefault,
        resolveAgentTimeoutMs: timeout_js_1.resolveAgentTimeoutMs,
        ensureAgentWorkspace: workspace_js_1.ensureAgentWorkspace,
    };
    (0, runtime_cache_js_1.defineCachedValue)(agentRuntime, "runEmbeddedAgent", () => (0, lazy_runtime_js_1.createLazyRuntimeMethod)(loadEmbeddedPiRuntime, (runtime) => runtime.runEmbeddedAgent));
    (0, runtime_cache_js_1.defineCachedValue)(agentRuntime, "runEmbeddedPiAgent", () => (0, lazy_runtime_js_1.createLazyRuntimeMethod)(loadEmbeddedPiRuntime, (runtime) => runtime.runEmbeddedPiAgent));
    (0, runtime_cache_js_1.defineCachedValue)(agentRuntime, "session", () => ({
        resolveStorePath: paths_js_1.resolveStorePath,
        loadSessionStore: store_js_1.loadSessionStore,
        saveSessionStore: store_js_1.saveSessionStore,
        resolveSessionFilePath: paths_js_1.resolveSessionFilePath,
    }));
    return agentRuntime;
}
