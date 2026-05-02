"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectConfigRuntimeEnvVars = collectConfigRuntimeEnvVars;
exports.collectConfigServiceEnvVars = collectConfigServiceEnvVars;
exports.collectConfigEnvVars = collectConfigEnvVars;
exports.createConfigRuntimeEnv = createConfigRuntimeEnv;
exports.applyConfigEnvVars = applyConfigEnvVars;
const host_env_security_js_1 = require("../infra/host-env-security.js");
const env_substitution_js_1 = require("./env-substitution.js");
function isBlockedConfigEnvVar(key) {
    return (0, host_env_security_js_1.isDangerousHostEnvVarName)(key) || (0, host_env_security_js_1.isDangerousHostEnvOverrideVarName)(key);
}
function collectConfigEnvVarsByTarget(cfg) {
    const envConfig = cfg?.env;
    if (!envConfig) {
        return {};
    }
    const entries = {};
    if (envConfig.vars) {
        for (const [rawKey, value] of Object.entries(envConfig.vars)) {
            if (!value) {
                continue;
            }
            const key = (0, host_env_security_js_1.normalizeEnvVarKey)(rawKey, { portable: true });
            if (!key) {
                continue;
            }
            if (isBlockedConfigEnvVar(key)) {
                continue;
            }
            entries[key] = value;
        }
    }
    for (const [rawKey, value] of Object.entries(envConfig)) {
        if (rawKey === "shellEnv" || rawKey === "vars") {
            continue;
        }
        if (typeof value !== "string" || !value.trim()) {
            continue;
        }
        const key = (0, host_env_security_js_1.normalizeEnvVarKey)(rawKey, { portable: true });
        if (!key) {
            continue;
        }
        if (isBlockedConfigEnvVar(key)) {
            continue;
        }
        entries[key] = value;
    }
    return entries;
}
function collectConfigRuntimeEnvVars(cfg) {
    return collectConfigEnvVarsByTarget(cfg);
}
function collectConfigServiceEnvVars(cfg) {
    return collectConfigEnvVarsByTarget(cfg);
}
/** @deprecated Use `collectConfigRuntimeEnvVars` or `collectConfigServiceEnvVars`. */
function collectConfigEnvVars(cfg) {
    return collectConfigRuntimeEnvVars(cfg);
}
function createConfigRuntimeEnv(cfg, baseEnv = process.env) {
    const env = { ...baseEnv };
    applyConfigEnvVars(cfg, env);
    return env;
}
function applyConfigEnvVars(cfg, env = process.env) {
    const entries = collectConfigRuntimeEnvVars(cfg);
    for (const [key, value] of Object.entries(entries)) {
        if (env[key]?.trim()) {
            continue;
        }
        // Skip values containing unresolved ${VAR} references — applyConfigEnvVars runs
        // before env substitution, so these would pollute process.env with literal placeholders
        // (e.g. process.env.OPENCLAW_GATEWAY_TOKEN = "${VAULT_TOKEN}") which downstream auth
        // resolution would accept as valid credentials.
        if ((0, env_substitution_js_1.containsEnvVarReference)(value)) {
            continue;
        }
        env[key] = value;
    }
}
