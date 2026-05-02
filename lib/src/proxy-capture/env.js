"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OPENCLAW_DEBUG_PROXY_REQUIRE = exports.OPENCLAW_DEBUG_PROXY_SESSION_ID = exports.OPENCLAW_DEBUG_PROXY_CERT_DIR = exports.OPENCLAW_DEBUG_PROXY_BLOB_DIR = exports.OPENCLAW_DEBUG_PROXY_DB_PATH = exports.OPENCLAW_DEBUG_PROXY_URL = exports.OPENCLAW_DEBUG_PROXY_ENABLED = void 0;
exports.resolveDebugProxySettings = resolveDebugProxySettings;
exports.applyDebugProxyEnv = applyDebugProxyEnv;
exports.createDebugProxyWebSocketAgent = createDebugProxyWebSocketAgent;
exports.resolveEffectiveDebugProxyUrl = resolveEffectiveDebugProxyUrl;
const node_crypto_1 = require("node:crypto");
const node_process_1 = __importDefault(require("node:process"));
const https_proxy_agent_1 = require("https-proxy-agent");
const paths_js_1 = require("./paths.js");
exports.OPENCLAW_DEBUG_PROXY_ENABLED = "OPENCLAW_DEBUG_PROXY_ENABLED";
exports.OPENCLAW_DEBUG_PROXY_URL = "OPENCLAW_DEBUG_PROXY_URL";
exports.OPENCLAW_DEBUG_PROXY_DB_PATH = "OPENCLAW_DEBUG_PROXY_DB_PATH";
exports.OPENCLAW_DEBUG_PROXY_BLOB_DIR = "OPENCLAW_DEBUG_PROXY_BLOB_DIR";
exports.OPENCLAW_DEBUG_PROXY_CERT_DIR = "OPENCLAW_DEBUG_PROXY_CERT_DIR";
exports.OPENCLAW_DEBUG_PROXY_SESSION_ID = "OPENCLAW_DEBUG_PROXY_SESSION_ID";
exports.OPENCLAW_DEBUG_PROXY_REQUIRE = "OPENCLAW_DEBUG_PROXY_REQUIRE";
let cachedImplicitSessionId;
function isTruthy(value) {
    return value === "1" || value === "true" || value === "yes" || value === "on";
}
function resolveDebugProxySettings(env = node_process_1.default.env) {
    const enabled = isTruthy(env[exports.OPENCLAW_DEBUG_PROXY_ENABLED]);
    const explicitSessionId = env[exports.OPENCLAW_DEBUG_PROXY_SESSION_ID]?.trim() || undefined;
    const sessionId = explicitSessionId ?? (cachedImplicitSessionId ?? (cachedImplicitSessionId = (0, node_crypto_1.randomUUID)()));
    return {
        enabled,
        required: isTruthy(env[exports.OPENCLAW_DEBUG_PROXY_REQUIRE]),
        proxyUrl: env[exports.OPENCLAW_DEBUG_PROXY_URL]?.trim() || undefined,
        dbPath: env[exports.OPENCLAW_DEBUG_PROXY_DB_PATH]?.trim() || (0, paths_js_1.resolveDebugProxyDbPath)(env),
        blobDir: env[exports.OPENCLAW_DEBUG_PROXY_BLOB_DIR]?.trim() || (0, paths_js_1.resolveDebugProxyBlobDir)(env),
        certDir: env[exports.OPENCLAW_DEBUG_PROXY_CERT_DIR]?.trim() || (0, paths_js_1.resolveDebugProxyCertDir)(env),
        sessionId,
        sourceProcess: "openclaw",
    };
}
function applyDebugProxyEnv(env, params) {
    return {
        ...env,
        [exports.OPENCLAW_DEBUG_PROXY_ENABLED]: "1",
        [exports.OPENCLAW_DEBUG_PROXY_REQUIRE]: "1",
        [exports.OPENCLAW_DEBUG_PROXY_URL]: params.proxyUrl,
        [exports.OPENCLAW_DEBUG_PROXY_DB_PATH]: params.dbPath ?? (0, paths_js_1.resolveDebugProxyDbPath)(env),
        [exports.OPENCLAW_DEBUG_PROXY_BLOB_DIR]: params.blobDir ?? (0, paths_js_1.resolveDebugProxyBlobDir)(env),
        [exports.OPENCLAW_DEBUG_PROXY_CERT_DIR]: params.certDir ?? (0, paths_js_1.resolveDebugProxyCertDir)(env),
        [exports.OPENCLAW_DEBUG_PROXY_SESSION_ID]: params.sessionId,
        HTTP_PROXY: params.proxyUrl,
        HTTPS_PROXY: params.proxyUrl,
        ALL_PROXY: params.proxyUrl,
    };
}
function createDebugProxyWebSocketAgent(settings) {
    if (!settings.enabled || !settings.proxyUrl) {
        return undefined;
    }
    return new https_proxy_agent_1.HttpsProxyAgent(settings.proxyUrl);
}
function resolveEffectiveDebugProxyUrl(configuredProxyUrl) {
    const explicit = configuredProxyUrl?.trim();
    if (explicit) {
        return explicit;
    }
    const settings = resolveDebugProxySettings();
    return settings.enabled ? settings.proxyUrl : undefined;
}
