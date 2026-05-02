"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSkillRuntimeConfig = resolveSkillRuntimeConfig;
const runtime_snapshot_js_1 = require("../../config/runtime-snapshot.js");
const types_secrets_js_1 = require("../../config/types.secrets.js");
function hasConfiguredSkillApiKeyRef(config) {
    const entries = config?.skills?.entries;
    if (!entries || typeof entries !== "object") {
        return false;
    }
    for (const skillConfig of Object.values(entries)) {
        if (!skillConfig || typeof skillConfig !== "object") {
            continue;
        }
        if ((0, types_secrets_js_1.coerceSecretRef)(skillConfig.apiKey) !== null) {
            return true;
        }
    }
    return false;
}
function resolveSkillRuntimeConfig(config) {
    const runtimeConfig = (0, runtime_snapshot_js_1.getRuntimeConfigSnapshot)();
    if (!runtimeConfig) {
        return config;
    }
    if (!config) {
        return runtimeConfig;
    }
    const runtimeHasRawSkillSecretRefs = hasConfiguredSkillApiKeyRef(runtimeConfig);
    const configHasRawSkillSecretRefs = hasConfiguredSkillApiKeyRef(config);
    if (runtimeHasRawSkillSecretRefs && !configHasRawSkillSecretRefs) {
        return config;
    }
    return runtimeConfig;
}
