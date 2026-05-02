"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readStateDirDotEnvVarsFromStateDir = readStateDirDotEnvVarsFromStateDir;
exports.readStateDirDotEnvVars = readStateDirDotEnvVars;
exports.collectDurableServiceEnvVars = collectDurableServiceEnvVars;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const dotenv_1 = __importDefault(require("dotenv"));
const host_env_security_js_1 = require("../infra/host-env-security.js");
const config_env_vars_js_1 = require("./config-env-vars.js");
const paths_js_1 = require("./paths.js");
function isBlockedServiceEnvVar(key) {
    return (0, host_env_security_js_1.isDangerousHostEnvVarName)(key) || (0, host_env_security_js_1.isDangerousHostEnvOverrideVarName)(key);
}
function parseStateDirDotEnvContent(content) {
    const parsed = dotenv_1.default.parse(content);
    const entries = {};
    for (const [rawKey, value] of Object.entries(parsed)) {
        if (!value?.trim()) {
            continue;
        }
        const key = (0, host_env_security_js_1.normalizeEnvVarKey)(rawKey, { portable: true });
        if (!key) {
            continue;
        }
        if (isBlockedServiceEnvVar(key)) {
            continue;
        }
        entries[key] = value;
    }
    return entries;
}
function readStateDirDotEnvVarsFromStateDir(stateDir) {
    const dotEnvPath = node_path_1.default.join(stateDir, ".env");
    try {
        return parseStateDirDotEnvContent(node_fs_1.default.readFileSync(dotEnvPath, "utf8"));
    }
    catch {
        return {};
    }
}
/**
 * Read and parse `~/.openclaw/.env` (or `$OPENCLAW_STATE_DIR/.env`), returning
 * a filtered record of key-value pairs suitable for embedding in a service
 * environment (LaunchAgent plist, systemd unit, Scheduled Task).
 */
function readStateDirDotEnvVars(env) {
    const stateDir = (0, paths_js_1.resolveStateDir)(env);
    return readStateDirDotEnvVarsFromStateDir(stateDir);
}
/**
 * Durable service env sources survive beyond the invoking shell and are safe to
 * persist into gateway install metadata.
 *
 * Precedence:
 * 1. state-dir `.env` file vars
 * 2. config service env vars
 */
function collectDurableServiceEnvVars(params) {
    return {
        ...readStateDirDotEnvVars(params.env),
        ...(0, config_env_vars_js_1.collectConfigServiceEnvVars)(params.config),
    };
}
