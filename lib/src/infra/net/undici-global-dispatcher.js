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
exports.DEFAULT_UNDICI_STREAM_TIMEOUT_MS = void 0;
exports.ensureGlobalUndiciEnvProxyDispatcher = ensureGlobalUndiciEnvProxyDispatcher;
exports.ensureGlobalUndiciStreamTimeouts = ensureGlobalUndiciStreamTimeouts;
exports.resetGlobalUndiciStreamTimeoutsForTests = resetGlobalUndiciStreamTimeoutsForTests;
const net = __importStar(require("node:net"));
const undici_1 = require("undici");
const wsl_js_1 = require("../wsl.js");
const proxy_env_js_1 = require("./proxy-env.js");
exports.DEFAULT_UNDICI_STREAM_TIMEOUT_MS = 30 * 60 * 1000;
const AUTO_SELECT_FAMILY_ATTEMPT_TIMEOUT_MS = 300;
let lastAppliedTimeoutKey = null;
let lastAppliedProxyBootstrap = false;
function resolveDispatcherKind(dispatcher) {
    const ctorName = dispatcher?.constructor?.name;
    if (typeof ctorName !== "string" || ctorName.length === 0) {
        return "unsupported";
    }
    if (ctorName.includes("EnvHttpProxyAgent")) {
        return "env-proxy";
    }
    if (ctorName.includes("ProxyAgent")) {
        return "unsupported";
    }
    if (ctorName.includes("Agent")) {
        return "agent";
    }
    return "unsupported";
}
function resolveAutoSelectFamily() {
    if (typeof net.getDefaultAutoSelectFamily !== "function") {
        return undefined;
    }
    try {
        const systemDefault = net.getDefaultAutoSelectFamily();
        // WSL2 has unstable IPv6 connectivity; disable autoSelectFamily to
        // force IPv4 connections and avoid "fetch failed" errors when reaching
        // Windows-host services (e.g. Ollama) from inside WSL2.
        if (systemDefault && (0, wsl_js_1.isWSL2Sync)()) {
            return false;
        }
        return systemDefault;
    }
    catch {
        return undefined;
    }
}
function resolveConnectOptions(autoSelectFamily) {
    if (autoSelectFamily === undefined) {
        return undefined;
    }
    return {
        autoSelectFamily,
        autoSelectFamilyAttemptTimeout: AUTO_SELECT_FAMILY_ATTEMPT_TIMEOUT_MS,
    };
}
function resolveDispatcherKey(params) {
    const autoSelectToken = params.autoSelectFamily === undefined ? "na" : params.autoSelectFamily ? "on" : "off";
    return `${params.kind}:${params.timeoutMs}:${autoSelectToken}`;
}
function resolveCurrentDispatcherKind() {
    let dispatcher;
    try {
        dispatcher = (0, undici_1.getGlobalDispatcher)();
    }
    catch {
        return null;
    }
    const currentKind = resolveDispatcherKind(dispatcher);
    return currentKind === "unsupported" ? null : currentKind;
}
function ensureGlobalUndiciEnvProxyDispatcher() {
    const shouldUseEnvProxy = (0, proxy_env_js_1.hasEnvHttpProxyConfigured)("https");
    if (!shouldUseEnvProxy) {
        return;
    }
    if (lastAppliedProxyBootstrap) {
        if (resolveCurrentDispatcherKind() === "env-proxy") {
            return;
        }
        lastAppliedProxyBootstrap = false;
    }
    const currentKind = resolveCurrentDispatcherKind();
    if (currentKind === null) {
        return;
    }
    if (currentKind === "env-proxy") {
        lastAppliedProxyBootstrap = true;
        return;
    }
    try {
        (0, undici_1.setGlobalDispatcher)(new undici_1.EnvHttpProxyAgent());
        lastAppliedProxyBootstrap = true;
    }
    catch {
        // Best-effort bootstrap only.
    }
}
function ensureGlobalUndiciStreamTimeouts(opts) {
    const timeoutMsRaw = opts?.timeoutMs ?? exports.DEFAULT_UNDICI_STREAM_TIMEOUT_MS;
    const timeoutMs = Math.max(1, Math.floor(timeoutMsRaw));
    if (!Number.isFinite(timeoutMsRaw)) {
        return;
    }
    const kind = resolveCurrentDispatcherKind();
    if (kind === null) {
        return;
    }
    const autoSelectFamily = resolveAutoSelectFamily();
    const nextKey = resolveDispatcherKey({ kind, timeoutMs, autoSelectFamily });
    if (lastAppliedTimeoutKey === nextKey) {
        return;
    }
    const connect = resolveConnectOptions(autoSelectFamily);
    try {
        if (kind === "env-proxy") {
            const proxyOptions = {
                bodyTimeout: timeoutMs,
                headersTimeout: timeoutMs,
                ...(connect ? { connect } : {}),
            };
            (0, undici_1.setGlobalDispatcher)(new undici_1.EnvHttpProxyAgent(proxyOptions));
        }
        else {
            (0, undici_1.setGlobalDispatcher)(new undici_1.Agent({
                bodyTimeout: timeoutMs,
                headersTimeout: timeoutMs,
                ...(connect ? { connect } : {}),
            }));
        }
        lastAppliedTimeoutKey = nextKey;
    }
    catch {
        // Best-effort hardening only.
    }
}
function resetGlobalUndiciStreamTimeoutsForTests() {
    lastAppliedTimeoutKey = null;
    lastAppliedProxyBootstrap = false;
}
