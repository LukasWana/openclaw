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
exports.MAX_TIMER_DELAY_MS = exports.MIN_PROBE_TIMEOUT_MS = void 0;
exports.clampProbeTimeoutMs = clampProbeTimeoutMs;
exports.probeGateway = probeGateway;
const node_crypto_1 = require("node:crypto");
const errors_js_1 = require("../infra/errors.js");
const client_js_1 = require("./client.js");
const method_scopes_js_1 = require("./method-scopes.js");
const net_js_1 = require("./net.js");
const client_info_js_1 = require("./protocol/client-info.js");
exports.MIN_PROBE_TIMEOUT_MS = 250;
exports.MAX_TIMER_DELAY_MS = 2147483647;
function clampProbeTimeoutMs(timeoutMs) {
    return Math.min(exports.MAX_TIMER_DELAY_MS, Math.max(exports.MIN_PROBE_TIMEOUT_MS, timeoutMs));
}
function formatProbeCloseError(close) {
    return `gateway closed (${close.code}): ${close.reason}`;
}
async function probeGateway(opts) {
    const startedAt = Date.now();
    const instanceId = (0, node_crypto_1.randomUUID)();
    let connectLatencyMs = null;
    let connectError = null;
    let close = null;
    const detailLevel = opts.includeDetails === false ? "none" : (opts.detailLevel ?? "full");
    const deviceIdentity = await (async () => {
        let hostname;
        try {
            hostname = new URL(opts.url).hostname;
        }
        catch {
            return null;
        }
        // Local authenticated probes should stay device-bound so read/detail RPCs
        // are not scope-limited by the shared-auth scope stripping hardening.
        if ((0, net_js_1.isLoopbackHost)(hostname) && !(opts.auth?.token || opts.auth?.password)) {
            return null;
        }
        try {
            const { loadOrCreateDeviceIdentity } = await Promise.resolve().then(() => __importStar(require("../infra/device-identity.js")));
            return loadOrCreateDeviceIdentity();
        }
        catch {
            // Read-only or restricted environments should still be able to run
            // token/password-auth detail probes without crashing on identity persistence.
            return null;
        }
    })();
    return await new Promise((resolve) => {
        let settled = false;
        let timer = null;
        const clearProbeTimer = () => {
            if (timer) {
                clearTimeout(timer);
                timer = null;
            }
        };
        const armProbeTimer = (onTimeout) => {
            clearProbeTimer();
            timer = setTimeout(onTimeout, clampProbeTimeoutMs(opts.timeoutMs));
        };
        const settle = (result) => {
            if (settled) {
                return;
            }
            settled = true;
            clearProbeTimer();
            client.stop();
            resolve({ url: opts.url, ...result });
        };
        const client = new client_js_1.GatewayClient({
            url: opts.url,
            token: opts.auth?.token,
            password: opts.auth?.password,
            tlsFingerprint: opts.tlsFingerprint,
            scopes: [method_scopes_js_1.READ_SCOPE],
            clientName: client_info_js_1.GATEWAY_CLIENT_NAMES.CLI,
            clientVersion: "dev",
            mode: client_info_js_1.GATEWAY_CLIENT_MODES.PROBE,
            instanceId,
            deviceIdentity,
            onConnectError: (err) => {
                connectError = (0, errors_js_1.formatErrorMessage)(err);
            },
            onClose: (code, reason) => {
                close = { code, reason };
                if (connectLatencyMs == null) {
                    settle({
                        ok: false,
                        connectLatencyMs,
                        error: formatProbeCloseError(close),
                        close,
                        health: null,
                        status: null,
                        presence: null,
                        configSnapshot: null,
                    });
                }
            },
            onHelloOk: async () => {
                connectLatencyMs = Date.now() - startedAt;
                if (detailLevel === "none") {
                    settle({
                        ok: true,
                        connectLatencyMs,
                        error: null,
                        close,
                        health: null,
                        status: null,
                        presence: null,
                        configSnapshot: null,
                    });
                    return;
                }
                // Once the gateway has accepted the session, a slow follow-up RPC should no longer
                // downgrade the probe to "unreachable". Give detail fetching its own budget.
                armProbeTimer(() => {
                    settle({
                        ok: false,
                        connectLatencyMs,
                        error: "timeout",
                        close,
                        health: null,
                        status: null,
                        presence: null,
                        configSnapshot: null,
                    });
                });
                try {
                    if (detailLevel === "presence") {
                        const presence = await client.request("system-presence");
                        settle({
                            ok: true,
                            connectLatencyMs,
                            error: null,
                            close,
                            health: null,
                            status: null,
                            presence: Array.isArray(presence) ? presence : null,
                            configSnapshot: null,
                        });
                        return;
                    }
                    const [health, status, presence, configSnapshot] = await Promise.all([
                        client.request("health"),
                        client.request("status"),
                        client.request("system-presence"),
                        client.request("config.get", {}),
                    ]);
                    settle({
                        ok: true,
                        connectLatencyMs,
                        error: null,
                        close,
                        health,
                        status,
                        presence: Array.isArray(presence) ? presence : null,
                        configSnapshot,
                    });
                }
                catch (err) {
                    settle({
                        ok: false,
                        connectLatencyMs,
                        error: (0, errors_js_1.formatErrorMessage)(err),
                        close,
                        health: null,
                        status: null,
                        presence: null,
                        configSnapshot: null,
                    });
                }
            },
        });
        armProbeTimer(() => {
            settle({
                ok: false,
                connectLatencyMs,
                error: connectError ? `connect failed: ${connectError}` : "timeout",
                close,
                health: null,
                status: null,
                presence: null,
                configSnapshot: null,
            });
        });
        client.start();
    });
}
