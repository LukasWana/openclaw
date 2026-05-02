"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveHookClientIpConfig = resolveHookClientIpConfig;
exports.createGatewayHooksRequestHandler = createGatewayHooksRequestHandler;
const node_crypto_1 = require("node:crypto");
const inbound_text_js_1 = require("../../auto-reply/reply/inbound-text.js");
const config_js_1 = require("../../config/config.js");
const sessions_js_1 = require("../../config/sessions.js");
const isolated_agent_js_1 = require("../../cron/isolated-agent.js");
const heartbeat_wake_js_1 = require("../../infra/heartbeat-wake.js");
const system_events_js_1 = require("../../infra/system-events.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const server_http_js_1 = require("../server-http.js");
function resolveHookClientIpConfig(cfg) {
    return {
        trustedProxies: cfg.gateway?.trustedProxies,
        allowRealIpFallback: cfg.gateway?.allowRealIpFallback === true,
    };
}
function createGatewayHooksRequestHandler(params) {
    const { deps, getHooksConfig, getClientIpConfig, bindHost, port, logHooks } = params;
    const dispatchWakeHook = (value) => {
        const sessionKey = (0, sessions_js_1.resolveMainSessionKeyFromConfig)();
        (0, system_events_js_1.enqueueSystemEvent)(value.text, { sessionKey, trusted: false });
        if (value.mode === "now") {
            (0, heartbeat_wake_js_1.requestHeartbeatNow)({ reason: "hook:wake" });
        }
    };
    const dispatchAgentHook = (value) => {
        const sessionKey = value.sessionKey;
        const mainSessionKey = (0, sessions_js_1.resolveMainSessionKeyFromConfig)();
        const safeName = (0, inbound_text_js_1.sanitizeInboundSystemTags)(value.name);
        const jobId = (0, node_crypto_1.randomUUID)();
        const now = Date.now();
        const delivery = value.deliver
            ? {
                mode: "announce",
                channel: value.channel,
                to: value.to,
            }
            : { mode: "none" };
        const job = {
            id: jobId,
            agentId: value.agentId,
            name: safeName,
            enabled: true,
            createdAtMs: now,
            updatedAtMs: now,
            schedule: { kind: "at", at: new Date(now).toISOString() },
            sessionTarget: "isolated",
            wakeMode: value.wakeMode,
            payload: {
                kind: "agentTurn",
                message: value.message,
                model: value.model,
                thinking: value.thinking,
                timeoutSeconds: value.timeoutSeconds,
                allowUnsafeExternalContent: value.allowUnsafeExternalContent,
                externalContentSource: value.externalContentSource,
            },
            delivery,
            state: { nextRunAtMs: now },
        };
        const runId = (0, node_crypto_1.randomUUID)();
        void (async () => {
            try {
                const cfg = (0, config_js_1.loadConfig)();
                const result = await (0, isolated_agent_js_1.runCronIsolatedAgentTurn)({
                    cfg,
                    deps,
                    job,
                    message: value.message,
                    sessionKey,
                    lane: "cron",
                    deliveryContract: "shared",
                });
                const summary = (0, string_coerce_js_1.normalizeOptionalString)(result.summary) ||
                    (0, string_coerce_js_1.normalizeOptionalString)(result.error) ||
                    result.status;
                const prefix = result.status === "ok" ? `Hook ${safeName}` : `Hook ${safeName} (${result.status})`;
                if (!result.delivered) {
                    (0, system_events_js_1.enqueueSystemEvent)(`${prefix}: ${summary}`.trim(), {
                        sessionKey: mainSessionKey,
                        trusted: false,
                    });
                    if (value.wakeMode === "now") {
                        (0, heartbeat_wake_js_1.requestHeartbeatNow)({ reason: `hook:${jobId}` });
                    }
                }
            }
            catch (err) {
                logHooks.warn(`hook agent failed: ${String(err)}`);
                (0, system_events_js_1.enqueueSystemEvent)(`Hook ${safeName} (error): ${String(err)}`, {
                    sessionKey: mainSessionKey,
                    trusted: false,
                });
                if (value.wakeMode === "now") {
                    (0, heartbeat_wake_js_1.requestHeartbeatNow)({ reason: `hook:${jobId}:error` });
                }
            }
        })();
        return runId;
    };
    return (0, server_http_js_1.createHooksRequestHandler)({
        getHooksConfig,
        bindHost,
        port,
        logHooks,
        getClientIpConfig,
        dispatchAgentHook,
        dispatchWakeHook,
    });
}
