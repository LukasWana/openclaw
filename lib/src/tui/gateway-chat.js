"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GatewayChatClient = void 0;
exports.resolveGatewayConnection = resolveGatewayConnection;
const node_crypto_1 = require("node:crypto");
const config_js_1 = require("../config/config.js");
const auth_mode_policy_js_1 = require("../gateway/auth-mode-policy.js");
const auth_surface_resolution_js_1 = require("../gateway/auth-surface-resolution.js");
const call_js_1 = require("../gateway/call.js");
const client_js_1 = require("../gateway/client.js");
const net_js_1 = require("../gateway/net.js");
const client_info_js_1 = require("../gateway/protocol/client-info.js");
const index_js_1 = require("../gateway/protocol/index.js");
const errors_js_1 = require("../infra/errors.js");
const version_js_1 = require("../version.js");
function throwGatewayAuthResolutionError(reason) {
    throw new Error([
        reason,
        "Fix: set OPENCLAW_GATEWAY_TOKEN/OPENCLAW_GATEWAY_PASSWORD, pass --token/--password,",
        "or resolve the configured secret provider for this credential.",
    ].join("\n"));
}
class GatewayChatClient {
    constructor(connection) {
        this.connection = connection;
        this.readyPromise = new Promise((resolve) => {
            this.resolveReady = resolve;
        });
        this.client = new client_js_1.GatewayClient({
            url: connection.url,
            token: connection.token,
            password: connection.password,
            clientName: client_info_js_1.GATEWAY_CLIENT_NAMES.TUI,
            clientDisplayName: "openclaw-tui",
            clientVersion: version_js_1.VERSION,
            platform: process.platform,
            mode: client_info_js_1.GATEWAY_CLIENT_MODES.UI,
            deviceIdentity: connection.allowInsecureLocalOperatorUi ? null : undefined,
            caps: [client_info_js_1.GATEWAY_CLIENT_CAPS.TOOL_EVENTS],
            instanceId: (0, node_crypto_1.randomUUID)(),
            minProtocol: index_js_1.PROTOCOL_VERSION,
            maxProtocol: index_js_1.PROTOCOL_VERSION,
            onHelloOk: (hello) => {
                this.hello = hello;
                this.resolveReady?.();
                this.onConnected?.();
            },
            onEvent: (evt) => {
                this.onEvent?.({
                    event: evt.event,
                    payload: evt.payload,
                    seq: evt.seq,
                });
            },
            onClose: (_code, reason) => {
                // Reset so waitForReady() blocks again until the next successful reconnect.
                this.readyPromise = new Promise((resolve) => {
                    this.resolveReady = resolve;
                });
                this.onDisconnected?.(reason);
            },
            onGap: (info) => {
                this.onGap?.(info);
            },
        });
    }
    static async connect(opts) {
        const connection = await resolveGatewayConnection(opts);
        return new GatewayChatClient(connection);
    }
    start() {
        this.client.start();
    }
    stop() {
        this.client.stop();
    }
    async waitForReady() {
        await this.readyPromise;
    }
    async sendChat(opts) {
        const runId = opts.runId ?? (0, node_crypto_1.randomUUID)();
        await this.client.request("chat.send", {
            sessionKey: opts.sessionKey,
            message: opts.message,
            thinking: opts.thinking,
            deliver: opts.deliver,
            timeoutMs: opts.timeoutMs,
            idempotencyKey: runId,
        });
        return { runId };
    }
    async abortChat(opts) {
        return await this.client.request("chat.abort", {
            sessionKey: opts.sessionKey,
            runId: opts.runId,
        });
    }
    async loadHistory(opts) {
        return await this.client.request("chat.history", {
            sessionKey: opts.sessionKey,
            limit: opts.limit,
        });
    }
    async listSessions(opts) {
        return await this.client.request("sessions.list", {
            limit: opts?.limit,
            activeMinutes: opts?.activeMinutes,
            includeGlobal: opts?.includeGlobal,
            includeUnknown: opts?.includeUnknown,
            includeDerivedTitles: opts?.includeDerivedTitles,
            includeLastMessage: opts?.includeLastMessage,
            agentId: opts?.agentId,
        });
    }
    async listAgents() {
        return await this.client.request("agents.list", {});
    }
    async patchSession(opts) {
        return await this.client.request("sessions.patch", opts);
    }
    async resetSession(key, reason) {
        return await this.client.request("sessions.reset", {
            key,
            ...(reason ? { reason } : {}),
        });
    }
    async getGatewayStatus() {
        return await this.client.request("status");
    }
    async listModels() {
        const res = await this.client.request("models.list");
        return Array.isArray(res?.models) ? res.models : [];
    }
}
exports.GatewayChatClient = GatewayChatClient;
async function resolveGatewayConnection(opts) {
    const config = (0, config_js_1.loadConfig)();
    const env = process.env;
    const gatewayAuthMode = config.gateway?.auth?.mode;
    const isRemoteMode = config.gateway?.mode === "remote";
    const urlOverride = typeof opts.url === "string" && opts.url.trim().length > 0 ? opts.url.trim() : undefined;
    const explicitAuth = (0, call_js_1.resolveExplicitGatewayAuth)({ token: opts.token, password: opts.password });
    (0, call_js_1.ensureExplicitGatewayAuth)({
        urlOverride,
        urlOverrideSource: "cli",
        explicitAuth,
        errorHint: "Fix: pass --token or --password when using --url.",
    });
    const url = (0, call_js_1.buildGatewayConnectionDetails)({
        config,
        ...(urlOverride ? { url: urlOverride } : {}),
    }).url;
    const allowInsecureLocalOperatorUi = (() => {
        if (config.gateway?.controlUi?.allowInsecureAuth !== true) {
            return false;
        }
        try {
            return (0, net_js_1.isLoopbackHost)(new URL(url).hostname);
        }
        catch {
            return false;
        }
    })();
    if (urlOverride) {
        return {
            url,
            token: explicitAuth.token,
            password: explicitAuth.password,
            allowInsecureLocalOperatorUi,
        };
    }
    if (isRemoteMode) {
        const resolved = await (0, auth_surface_resolution_js_1.resolveGatewayInteractiveSurfaceAuth)({
            config,
            env,
            explicitAuth,
            surface: "remote",
        });
        if (resolved.failureReason) {
            throwGatewayAuthResolutionError(resolved.failureReason);
        }
        return {
            url,
            token: resolved.token,
            password: resolved.password,
            allowInsecureLocalOperatorUi: false,
        };
    }
    if (gatewayAuthMode === "none" || gatewayAuthMode === "trusted-proxy") {
        const resolved = await (0, auth_surface_resolution_js_1.resolveGatewayInteractiveSurfaceAuth)({
            config,
            env,
            explicitAuth,
            surface: "local",
        });
        return {
            url,
            token: resolved.token,
            password: resolved.password,
            allowInsecureLocalOperatorUi,
        };
    }
    try {
        (0, auth_mode_policy_js_1.assertExplicitGatewayAuthModeWhenBothConfigured)(config);
    }
    catch (err) {
        throwGatewayAuthResolutionError((0, errors_js_1.formatErrorMessage)(err));
    }
    const resolved = await (0, auth_surface_resolution_js_1.resolveGatewayInteractiveSurfaceAuth)({
        config,
        env,
        explicitAuth,
        surface: "local",
    });
    if (resolved.failureReason) {
        throwGatewayAuthResolutionError(resolved.failureReason);
    }
    return {
        url,
        token: resolved.token,
        password: resolved.password,
        allowInsecureLocalOperatorUi,
    };
}
