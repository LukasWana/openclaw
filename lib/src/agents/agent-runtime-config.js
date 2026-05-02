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
exports.resolveAgentRuntimeConfig = resolveAgentRuntimeConfig;
const command_secret_targets_js_1 = require("../cli/command-secret-targets.js");
const io_js_1 = require("../config/io.js");
const runtime_snapshot_js_1 = require("../config/runtime-snapshot.js");
const types_secrets_js_1 = require("../config/types.secrets.js");
async function resolveAgentRuntimeConfig(runtime, params) {
    const loadedRaw = (0, io_js_1.loadConfig)();
    const sourceConfig = await (async () => {
        try {
            const { snapshot } = await (0, io_js_1.readConfigFileSnapshotForWrite)();
            if (snapshot.valid) {
                return snapshot.resolved;
            }
        }
        catch {
            // Fall back to runtime-loaded config when source snapshot is unavailable.
        }
        return loadedRaw;
    })();
    const includeChannelTargets = params?.runtimeTargetsChannelSecrets === true;
    const cfg = hasAgentRuntimeSecretRefs({
        config: loadedRaw,
        includeChannelTargets,
    })
        ? (await (await Promise.resolve().then(() => __importStar(require("../cli/command-config-resolution.runtime.js")))).resolveCommandConfigWithSecrets({
            config: loadedRaw,
            commandName: "agent",
            targetIds: (0, command_secret_targets_js_1.getAgentRuntimeCommandSecretTargetIds)({
                includeChannelTargets,
            }),
            runtime,
        })).resolvedConfig
        : loadedRaw;
    (0, runtime_snapshot_js_1.setRuntimeConfigSnapshot)(cfg, sourceConfig);
    return { loadedRaw, sourceConfig, cfg };
}
function hasNestedSecretRef(value) {
    if ((0, types_secrets_js_1.isSecretRef)(value)) {
        return true;
    }
    if (Array.isArray(value)) {
        return value.some((entry) => hasNestedSecretRef(entry));
    }
    if (!value || typeof value !== "object") {
        return false;
    }
    return Object.values(value).some((entry) => hasNestedSecretRef(entry));
}
function hasAgentRuntimeSecretRefs(params) {
    const { config } = params;
    if (hasNestedSecretRef(config.models?.providers)) {
        return true;
    }
    if (hasNestedSecretRef(config.agents?.defaults?.memorySearch?.remote?.apiKey)) {
        return true;
    }
    if (Array.isArray(config.agents?.list) &&
        config.agents.list.some((agent) => hasNestedSecretRef(agent?.memorySearch?.remote?.apiKey))) {
        return true;
    }
    if (hasNestedSecretRef(config.messages?.tts?.providers)) {
        return true;
    }
    if (hasNestedSecretRef(config.skills?.entries)) {
        return true;
    }
    if (hasNestedSecretRef(config.tools?.web?.search)) {
        return true;
    }
    if (config.plugins?.entries &&
        Object.values(config.plugins.entries).some((entry) => hasNestedSecretRef({
            webSearch: entry?.config?.webSearch,
            webFetch: entry?.config?.webFetch,
        }))) {
        return true;
    }
    return params.includeChannelTargets ? hasNestedSecretRef(config.channels) : false;
}
