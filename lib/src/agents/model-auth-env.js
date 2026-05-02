"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveEnvApiKey = resolveEnvApiKey;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const shell_env_js_1 = require("../infra/shell-env.js");
const setup_registry_js_1 = require("../plugins/setup-registry.js");
const normalize_secret_input_js_1 = require("../utils/normalize-secret-input.js");
const model_auth_env_vars_js_1 = require("./model-auth-env-vars.js");
const model_auth_markers_js_1 = require("./model-auth-markers.js");
const provider_auth_aliases_js_1 = require("./provider-auth-aliases.js");
function hasGoogleVertexAdcCredentials(env) {
    const explicitCredentialsPath = (0, normalize_secret_input_js_1.normalizeOptionalSecretInput)(env.GOOGLE_APPLICATION_CREDENTIALS);
    if (explicitCredentialsPath) {
        return node_fs_1.default.existsSync(explicitCredentialsPath);
    }
    const homeDir = (0, normalize_secret_input_js_1.normalizeOptionalSecretInput)(env.HOME) ?? node_os_1.default.homedir();
    return node_fs_1.default.existsSync(node_path_1.default.join(homeDir, ".config", "gcloud", "application_default_credentials.json"));
}
function resolveGoogleVertexEnvApiKey(env) {
    const explicitApiKey = (0, normalize_secret_input_js_1.normalizeOptionalSecretInput)(env.GOOGLE_CLOUD_API_KEY);
    if (explicitApiKey) {
        return explicitApiKey;
    }
    const hasProject = Boolean(env.GOOGLE_CLOUD_PROJECT || env.GCLOUD_PROJECT);
    const hasLocation = Boolean(env.GOOGLE_CLOUD_LOCATION);
    return hasProject && hasLocation && hasGoogleVertexAdcCredentials(env)
        ? model_auth_markers_js_1.GCP_VERTEX_CREDENTIALS_MARKER
        : undefined;
}
function resolveEnvApiKey(provider, env = process.env) {
    const normalized = (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(provider, { env });
    const candidateMap = (0, model_auth_env_vars_js_1.resolveProviderEnvApiKeyCandidates)({ env });
    const applied = new Set((0, shell_env_js_1.getShellEnvAppliedKeys)());
    const pick = (envVar) => {
        const value = (0, normalize_secret_input_js_1.normalizeOptionalSecretInput)(env[envVar]);
        if (!value) {
            return null;
        }
        const source = applied.has(envVar) ? `shell env: ${envVar}` : `env: ${envVar}`;
        return { apiKey: value, source };
    };
    const candidates = Object.hasOwn(candidateMap, normalized) ? candidateMap[normalized] : undefined;
    if (Array.isArray(candidates)) {
        for (const envVar of candidates) {
            const resolved = pick(envVar);
            if (resolved) {
                return resolved;
            }
        }
        return null;
    }
    if (normalized === "google-vertex") {
        const envKey = resolveGoogleVertexEnvApiKey(env);
        if (!envKey) {
            return null;
        }
        return { apiKey: envKey, source: "gcloud adc" };
    }
    const setupProvider = (0, setup_registry_js_1.resolvePluginSetupProvider)({
        provider: normalized,
        env,
    });
    if (setupProvider?.resolveConfigApiKey) {
        const resolved = setupProvider.resolveConfigApiKey({
            provider: normalized,
            env,
        });
        if (resolved?.trim()) {
            return {
                apiKey: resolved,
                source: resolved === model_auth_markers_js_1.GCP_VERTEX_CREDENTIALS_MARKER ? "gcloud adc" : "env",
            };
        }
    }
    return null;
}
