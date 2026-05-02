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
exports.prepareSecretsRuntimeSnapshot = prepareSecretsRuntimeSnapshot;
exports.activateSecretsRuntimeSnapshot = activateSecretsRuntimeSnapshot;
exports.getActiveSecretsRuntimeSnapshot = getActiveSecretsRuntimeSnapshot;
exports.getActiveRuntimeWebToolsMetadata = getActiveRuntimeWebToolsMetadata;
exports.clearSecretsRuntimeSnapshot = clearSecretsRuntimeSnapshot;
const agent_paths_js_1 = require("../agents/agent-paths.js");
const agent_scope_js_1 = require("../agents/agent-scope.js");
const auth_profiles_js_1 = require("../agents/auth-profiles.js");
const config_js_1 = require("../config/config.js");
const utils_js_1 = require("../utils.js");
const runtime_web_tools_state_js_1 = require("./runtime-web-tools-state.js");
const RUNTIME_PATH_ENV_KEYS = [
    "HOME",
    "USERPROFILE",
    "HOMEDRIVE",
    "HOMEPATH",
    "OPENCLAW_HOME",
    "OPENCLAW_STATE_DIR",
    "OPENCLAW_CONFIG_PATH",
    "OPENCLAW_AGENT_DIR",
    "PI_CODING_AGENT_DIR",
    "OPENCLAW_TEST_FAST",
];
let activeSnapshot = null;
let activeRefreshContext = null;
const preparedSnapshotRefreshContext = new WeakMap();
let runtimeManifestPromise = null;
let runtimePreparePromise = null;
function loadRuntimeManifestHelpers() {
    runtimeManifestPromise ?? (runtimeManifestPromise = Promise.resolve().then(() => __importStar(require("./runtime-manifest.runtime.js"))));
    return runtimeManifestPromise;
}
function loadRuntimePrepareHelpers() {
    runtimePreparePromise ?? (runtimePreparePromise = Promise.resolve().then(() => __importStar(require("./runtime-prepare.runtime.js"))));
    return runtimePreparePromise;
}
function cloneSnapshot(snapshot) {
    return {
        sourceConfig: structuredClone(snapshot.sourceConfig),
        config: structuredClone(snapshot.config),
        authStores: snapshot.authStores.map((entry) => ({
            agentDir: entry.agentDir,
            store: structuredClone(entry.store),
        })),
        warnings: snapshot.warnings.map((warning) => ({ ...warning })),
        webTools: structuredClone(snapshot.webTools),
    };
}
function cloneRefreshContext(context) {
    return {
        env: { ...context.env },
        explicitAgentDirs: context.explicitAgentDirs ? [...context.explicitAgentDirs] : null,
        loadAuthStore: context.loadAuthStore,
        loadablePluginOrigins: new Map(context.loadablePluginOrigins),
    };
}
function clearActiveSecretsRuntimeState() {
    activeSnapshot = null;
    activeRefreshContext = null;
    (0, runtime_web_tools_state_js_1.clearActiveRuntimeWebToolsMetadata)();
    (0, config_js_1.setRuntimeConfigSnapshotRefreshHandler)(null);
    (0, config_js_1.clearRuntimeConfigSnapshot)();
    (0, auth_profiles_js_1.clearRuntimeAuthProfileStoreSnapshots)();
}
function collectCandidateAgentDirs(config, env = process.env) {
    const dirs = new Set();
    dirs.add((0, utils_js_1.resolveUserPath)((0, agent_paths_js_1.resolveOpenClawAgentDir)(env), env));
    for (const agentId of (0, agent_scope_js_1.listAgentIds)(config)) {
        dirs.add((0, utils_js_1.resolveUserPath)((0, agent_scope_js_1.resolveAgentDir)(config, agentId, env), env));
    }
    return [...dirs];
}
function resolveRefreshAgentDirs(config, context) {
    const configDerived = collectCandidateAgentDirs(config, context.env);
    if (!context.explicitAgentDirs || context.explicitAgentDirs.length === 0) {
        return configDerived;
    }
    return [...new Set([...context.explicitAgentDirs, ...configDerived])];
}
async function resolveLoadablePluginOrigins(params) {
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.config, (0, agent_scope_js_1.resolveDefaultAgentId)(params.config));
    const { loadPluginManifestRegistry } = await loadRuntimeManifestHelpers();
    const manifestRegistry = loadPluginManifestRegistry({
        config: params.config,
        workspaceDir,
        cache: true,
        env: params.env,
    });
    return new Map(manifestRegistry.plugins.map((record) => [record.id, record.origin]));
}
function mergeSecretsRuntimeEnv(env) {
    const merged = { ...(env ?? process.env) };
    for (const key of RUNTIME_PATH_ENV_KEYS) {
        if (merged[key] !== undefined) {
            continue;
        }
        const processValue = process.env[key];
        if (processValue !== undefined) {
            merged[key] = processValue;
        }
    }
    return merged;
}
function hasConfiguredPluginEntries(config) {
    const entries = config.plugins?.entries;
    return (!!entries &&
        typeof entries === "object" &&
        !Array.isArray(entries) &&
        Object.keys(entries).length > 0);
}
async function prepareSecretsRuntimeSnapshot(params) {
    const { applyResolvedAssignments, collectAuthStoreAssignments, collectConfigAssignments, createResolverContext, resolveRuntimeWebTools, resolveSecretRefValues, } = await loadRuntimePrepareHelpers();
    const runtimeEnv = mergeSecretsRuntimeEnv(params.env);
    const sourceConfig = structuredClone(params.config);
    const resolvedConfig = structuredClone(params.config);
    const loadablePluginOrigins = params.loadablePluginOrigins ??
        (hasConfiguredPluginEntries(sourceConfig)
            ? await resolveLoadablePluginOrigins({ config: sourceConfig, env: runtimeEnv })
            : new Map());
    const context = createResolverContext({
        sourceConfig,
        env: runtimeEnv,
    });
    collectConfigAssignments({
        config: resolvedConfig,
        context,
        loadablePluginOrigins,
    });
    const includeAuthStoreRefs = params.includeAuthStoreRefs ?? true;
    const authStores = [];
    const loadAuthStore = params.loadAuthStore ?? auth_profiles_js_1.loadAuthProfileStoreForSecretsRuntime;
    const candidateDirs = params.agentDirs?.length
        ? [...new Set(params.agentDirs.map((entry) => (0, utils_js_1.resolveUserPath)(entry, runtimeEnv)))]
        : collectCandidateAgentDirs(resolvedConfig, runtimeEnv);
    if (includeAuthStoreRefs) {
        for (const agentDir of candidateDirs) {
            const store = structuredClone(loadAuthStore(agentDir));
            collectAuthStoreAssignments({
                store,
                context,
                agentDir,
            });
            authStores.push({ agentDir, store });
        }
    }
    if (context.assignments.length > 0) {
        const refs = context.assignments.map((assignment) => assignment.ref);
        const resolved = await resolveSecretRefValues(refs, {
            config: sourceConfig,
            env: context.env,
            cache: context.cache,
        });
        applyResolvedAssignments({
            assignments: context.assignments,
            resolved,
        });
    }
    const snapshot = {
        sourceConfig,
        config: resolvedConfig,
        authStores,
        warnings: context.warnings,
        webTools: await resolveRuntimeWebTools({
            sourceConfig,
            resolvedConfig,
            context,
        }),
    };
    preparedSnapshotRefreshContext.set(snapshot, {
        env: runtimeEnv,
        explicitAgentDirs: params.agentDirs?.length ? [...candidateDirs] : null,
        loadAuthStore,
        loadablePluginOrigins,
    });
    return snapshot;
}
function activateSecretsRuntimeSnapshot(snapshot) {
    const next = cloneSnapshot(snapshot);
    const refreshContext = preparedSnapshotRefreshContext.get(snapshot) ??
        activeRefreshContext ??
        {
            env: { ...process.env },
            explicitAgentDirs: null,
            loadAuthStore: auth_profiles_js_1.loadAuthProfileStoreForSecretsRuntime,
            loadablePluginOrigins: new Map(),
        };
    (0, config_js_1.setRuntimeConfigSnapshot)(next.config, next.sourceConfig);
    (0, auth_profiles_js_1.replaceRuntimeAuthProfileStoreSnapshots)(next.authStores);
    activeSnapshot = next;
    activeRefreshContext = cloneRefreshContext(refreshContext);
    (0, runtime_web_tools_state_js_1.setActiveRuntimeWebToolsMetadata)(next.webTools);
    (0, config_js_1.setRuntimeConfigSnapshotRefreshHandler)({
        refresh: async ({ sourceConfig }) => {
            if (!activeSnapshot || !activeRefreshContext) {
                return false;
            }
            const refreshed = await prepareSecretsRuntimeSnapshot({
                config: sourceConfig,
                env: activeRefreshContext.env,
                agentDirs: resolveRefreshAgentDirs(sourceConfig, activeRefreshContext),
                loadAuthStore: activeRefreshContext.loadAuthStore,
                loadablePluginOrigins: activeRefreshContext.loadablePluginOrigins,
            });
            activateSecretsRuntimeSnapshot(refreshed);
            return true;
        },
    });
}
function getActiveSecretsRuntimeSnapshot() {
    if (!activeSnapshot) {
        return null;
    }
    const snapshot = cloneSnapshot(activeSnapshot);
    if (activeRefreshContext) {
        preparedSnapshotRefreshContext.set(snapshot, cloneRefreshContext(activeRefreshContext));
    }
    return snapshot;
}
function getActiveRuntimeWebToolsMetadata() {
    return (0, runtime_web_tools_state_js_1.getActiveRuntimeWebToolsMetadata)();
}
function clearSecretsRuntimeSnapshot() {
    clearActiveSecretsRuntimeState();
}
