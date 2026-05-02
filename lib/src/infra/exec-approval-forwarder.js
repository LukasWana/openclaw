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
exports.createExecApprovalForwarder = createExecApprovalForwarder;
exports.shouldForwardExecApproval = shouldForwardExecApproval;
const index_js_1 = require("../channels/plugins/index.js");
const config_js_1 = require("../config/config.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const approval_renderers_js_1 = require("../plugin-sdk/approval-renderers.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const approval_request_filters_js_1 = require("./approval-request-filters.js");
const exec_approval_command_display_js_1 = require("./exec-approval-command-display.js");
const exec_approval_reply_js_1 = require("./exec-approval-reply.js");
const exec_approvals_js_1 = require("./exec-approvals.js");
const plugin_approvals_js_1 = require("./plugin-approvals.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("gateway/exec-approvals");
const DEFAULT_MODE = "session";
const SYNTHETIC_APPROVAL_REQUEST_ID = "__approval-routing__";
let execApprovalForwarderRuntimePromise = null;
function loadExecApprovalForwarderRuntime() {
    execApprovalForwarderRuntimePromise ?? (execApprovalForwarderRuntimePromise = Promise.resolve().then(() => __importStar(require("./exec-approval-forwarder.runtime.js"))));
    return execApprovalForwarderRuntimePromise;
}
function normalizeMode(mode) {
    return mode ?? DEFAULT_MODE;
}
function shouldForwardRoute(params) {
    const config = params.config;
    if (!config?.enabled) {
        return false;
    }
    return (0, approval_request_filters_js_1.matchesApprovalRequestFilters)({
        request: params.routeRequest,
        agentFilter: config.agentFilter,
        sessionFilter: config.sessionFilter,
        fallbackAgentIdFromSessionKey: true,
    });
}
function buildTargetKey(target) {
    const channel = (0, message_channel_js_1.normalizeMessageChannel)(target.channel) ?? target.channel;
    const accountId = target.accountId ?? "";
    const threadId = target.threadId ?? "";
    return [channel, target.to, accountId, threadId].join(":");
}
function buildSyntheticApprovalRequest(routeRequest) {
    return {
        id: SYNTHETIC_APPROVAL_REQUEST_ID,
        request: {
            command: "",
            agentId: routeRequest.agentId ?? null,
            sessionKey: routeRequest.sessionKey ?? null,
            turnSourceChannel: routeRequest.turnSourceChannel ?? null,
            turnSourceTo: routeRequest.turnSourceTo ?? null,
            turnSourceAccountId: routeRequest.turnSourceAccountId ?? null,
            turnSourceThreadId: routeRequest.turnSourceThreadId ?? null,
        },
        createdAtMs: 0,
        expiresAtMs: 0,
    };
}
function shouldSkipForwardingFallback(params) {
    const channel = (0, message_channel_js_1.normalizeMessageChannel)(params.target.channel) ?? params.target.channel;
    if (!channel) {
        return false;
    }
    const adapter = (0, index_js_1.resolveChannelApprovalAdapter)((0, index_js_1.getLoadedChannelPlugin)(channel));
    return (adapter?.delivery?.shouldSuppressForwardingFallback?.({
        cfg: params.cfg,
        approvalKind: params.approvalKind,
        target: params.target,
        request: buildSyntheticApprovalRequest(params.routeRequest),
    }) ?? false);
}
function formatApprovalCommand(command) {
    if (!command.includes("\n") && !command.includes("`")) {
        return { inline: true, text: `\`${command}\`` };
    }
    let fence = "```";
    while (command.includes(fence)) {
        fence += "`";
    }
    return { inline: false, text: `${fence}\n${command}\n${fence}` };
}
function buildRequestMessage(request, nowMs) {
    const allowedDecisions = (0, exec_approvals_js_1.resolveExecApprovalRequestAllowedDecisions)(request.request);
    const decisionText = allowedDecisions.join("|");
    const lines = ["🔒 Exec approval required", `ID: ${request.id}`];
    const command = formatApprovalCommand((0, exec_approval_command_display_js_1.resolveExecApprovalCommandDisplay)(request.request).commandText);
    if (command.inline) {
        lines.push(`Command: ${command.text}`);
    }
    else {
        lines.push("Command:");
        lines.push(command.text);
    }
    if (request.request.cwd) {
        lines.push(`CWD: ${request.request.cwd}`);
    }
    if (request.request.nodeId) {
        lines.push(`Node: ${request.request.nodeId}`);
    }
    if (Array.isArray(request.request.envKeys) && request.request.envKeys.length > 0) {
        lines.push(`Env overrides: ${request.request.envKeys.join(", ")}`);
    }
    if (request.request.host) {
        lines.push(`Host: ${request.request.host}`);
    }
    if (request.request.agentId) {
        lines.push(`Agent: ${request.request.agentId}`);
    }
    if (request.request.security) {
        lines.push(`Security: ${request.request.security}`);
    }
    if (request.request.ask) {
        lines.push(`Ask: ${request.request.ask}`);
    }
    lines.push(`Expires in: ${(0, exec_approval_reply_js_1.formatExecApprovalExpiresIn)(request.expiresAtMs, nowMs)}`);
    lines.push("Mode: foreground (interactive approvals available in this chat).");
    lines.push(allowedDecisions.includes("allow-always")
        ? "Background mode note: non-interactive runs cannot wait for chat approvals; use pre-approved policy (allow-always or ask=off)."
        : "Background mode note: non-interactive runs cannot wait for chat approvals; the effective policy still requires per-run approval unless ask=off.");
    lines.push(`Reply with: /approve <id> ${decisionText}`);
    if (!allowedDecisions.includes("allow-always")) {
        lines.push("Allow Always is unavailable because the effective policy requires approval every time.");
    }
    return lines.join("\n");
}
const decisionLabel = plugin_approvals_js_1.approvalDecisionLabel;
function buildResolvedMessage(resolved) {
    const base = `✅ Exec approval ${decisionLabel(resolved.decision)}.`;
    const by = resolved.resolvedBy ? ` Resolved by ${resolved.resolvedBy}.` : "";
    return `${base}${by} ID: ${resolved.id}`;
}
function buildExpiredMessage(request) {
    return `⏱️ Exec approval expired. ID: ${request.id}`;
}
function normalizeTurnSourceChannel(value) {
    const normalized = value ? (0, message_channel_js_1.normalizeMessageChannel)(value) : undefined;
    return normalized && (0, message_channel_js_1.isDeliverableMessageChannel)(normalized) ? normalized : undefined;
}
function extractApprovalRouteRequest(request) {
    if (!request) {
        return null;
    }
    return {
        agentId: request.agentId ?? null,
        sessionKey: request.sessionKey ?? null,
        turnSourceChannel: request.turnSourceChannel ?? null,
        turnSourceTo: request.turnSourceTo ?? null,
        turnSourceAccountId: request.turnSourceAccountId ?? null,
        turnSourceThreadId: request.turnSourceThreadId ?? null,
    };
}
function defaultResolveSessionTarget(params) {
    return loadExecApprovalForwarderRuntime().then(({ resolveExecApprovalSessionTarget }) => {
        const resolvedTarget = resolveExecApprovalSessionTarget({
            cfg: params.cfg,
            request: params.request,
            turnSourceChannel: normalizeTurnSourceChannel(params.request.request.turnSourceChannel),
            turnSourceTo: (0, string_coerce_js_1.normalizeOptionalString)(params.request.request.turnSourceTo),
            turnSourceAccountId: (0, string_coerce_js_1.normalizeOptionalString)(params.request.request.turnSourceAccountId),
            turnSourceThreadId: params.request.request.turnSourceThreadId ?? undefined,
        });
        if (!resolvedTarget?.channel || !resolvedTarget.to) {
            return null;
        }
        const channel = resolvedTarget.channel;
        if (!(0, message_channel_js_1.isDeliverableMessageChannel)(channel)) {
            return null;
        }
        return {
            channel,
            to: resolvedTarget.to,
            accountId: resolvedTarget.accountId,
            threadId: resolvedTarget.threadId,
        };
    });
}
async function deliverToTargets(params) {
    const deliveries = params.targets.map(async (target) => {
        if (params.shouldSend && !params.shouldSend()) {
            return;
        }
        const channel = (0, message_channel_js_1.normalizeMessageChannel)(target.channel) ?? target.channel;
        if (!(0, message_channel_js_1.isDeliverableMessageChannel)(channel)) {
            return;
        }
        try {
            const payload = params.buildPayload(target);
            await params.beforeDeliver?.(target, payload);
            await params.deliver({
                cfg: params.cfg,
                channel,
                to: target.to,
                accountId: target.accountId,
                threadId: target.threadId,
                payloads: [payload],
            });
        }
        catch (err) {
            log.error(`exec approvals: failed to deliver to ${channel}:${target.to}: ${String(err)}`);
        }
    });
    await Promise.allSettled(deliveries);
}
function buildApprovalRenderPayload(params) {
    const channel = (0, message_channel_js_1.normalizeMessageChannel)(params.target.channel) ?? params.target.channel;
    const adapterPayload = channel
        ? params.resolveRenderer((0, index_js_1.resolveChannelApprovalAdapter)((0, index_js_1.getLoadedChannelPlugin)(channel)))?.(params.renderParams)
        : null;
    return adapterPayload ?? params.buildFallback();
}
function buildExecPendingPayload(params) {
    return buildApprovalRenderPayload({
        target: params.target,
        renderParams: params,
        resolveRenderer: (adapter) => adapter?.render?.exec?.buildPendingPayload,
        buildFallback: () => (0, approval_renderers_js_1.buildApprovalPendingReplyPayload)({
            approvalId: params.request.id,
            approvalSlug: params.request.id.slice(0, 8),
            text: buildRequestMessage(params.request, params.nowMs),
            agentId: params.request.request.agentId ?? null,
            allowedDecisions: (0, exec_approvals_js_1.resolveExecApprovalRequestAllowedDecisions)(params.request.request),
            sessionKey: params.request.request.sessionKey ?? null,
        }),
    });
}
function buildExecResolvedPayload(params) {
    return buildApprovalRenderPayload({
        target: params.target,
        renderParams: params,
        resolveRenderer: (adapter) => adapter?.render?.exec?.buildResolvedPayload,
        buildFallback: () => (0, approval_renderers_js_1.buildApprovalResolvedReplyPayload)({
            approvalId: params.resolved.id,
            approvalSlug: params.resolved.id.slice(0, 8),
            text: buildResolvedMessage(params.resolved),
        }),
    });
}
function buildPluginPendingPayload(params) {
    return buildApprovalRenderPayload({
        target: params.target,
        renderParams: params,
        resolveRenderer: (adapter) => adapter?.render?.plugin?.buildPendingPayload,
        buildFallback: () => (0, approval_renderers_js_1.buildPluginApprovalPendingReplyPayload)({
            request: params.request,
            nowMs: params.nowMs,
            text: (0, plugin_approvals_js_1.buildPluginApprovalRequestMessage)(params.request, params.nowMs),
        }),
    });
}
function buildPluginResolvedPayload(params) {
    return buildApprovalRenderPayload({
        target: params.target,
        renderParams: params,
        resolveRenderer: (adapter) => adapter?.render?.plugin?.buildResolvedPayload,
        buildFallback: () => (0, approval_renderers_js_1.buildPluginApprovalResolvedReplyPayload)({
            resolved: params.resolved,
        }),
    });
}
async function resolveForwardTargets(params) {
    const mode = normalizeMode(params.config?.mode);
    const targets = [];
    const seen = new Set();
    if (mode === "session" || mode === "both") {
        const sessionTarget = await params.resolveSessionTarget({
            cfg: params.cfg,
            request: buildSyntheticApprovalRequest(params.routeRequest),
        });
        if (sessionTarget) {
            const key = buildTargetKey(sessionTarget);
            if (!seen.has(key)) {
                seen.add(key);
                targets.push({ ...sessionTarget, source: "session" });
            }
        }
    }
    if (mode === "targets" || mode === "both") {
        const explicitTargets = params.config?.targets ?? [];
        for (const target of explicitTargets) {
            const key = buildTargetKey(target);
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            targets.push({ ...target, source: "target" });
        }
    }
    return targets;
}
function createApprovalHandlers(params) {
    const pending = new Map();
    const handleRequested = async (request) => {
        const cfg = params.getConfig();
        const config = params.strategy.config(cfg);
        const requestId = params.strategy.getRequestId(request);
        const routeRequest = params.strategy.getRouteRequestFromRequest(request);
        const filteredTargets = [
            ...(shouldForwardRoute({ config, routeRequest })
                ? await resolveForwardTargets({
                    cfg,
                    config,
                    routeRequest,
                    resolveSessionTarget: params.resolveSessionTarget,
                })
                : []),
        ].filter((target) => !shouldSkipForwardingFallback({
            approvalKind: params.strategy.kind,
            target,
            cfg,
            routeRequest,
        }));
        if (filteredTargets.length === 0) {
            return false;
        }
        const expiresInMs = Math.max(0, params.strategy.getExpiresAtMs(request) - params.nowMs());
        const timeoutId = setTimeout(() => {
            void (async () => {
                const entry = pending.get(requestId);
                if (!entry) {
                    return;
                }
                pending.delete(requestId);
                await deliverToTargets({
                    cfg,
                    targets: entry.targets,
                    buildPayload: () => ({ text: params.strategy.buildExpiredText(request) }),
                    deliver: params.deliver,
                });
            })();
        }, expiresInMs);
        timeoutId.unref?.();
        const pendingEntry = {
            routeRequest,
            targets: filteredTargets,
            timeoutId,
        };
        pending.set(requestId, pendingEntry);
        if (pending.get(requestId) !== pendingEntry) {
            return false;
        }
        void deliverToTargets({
            cfg,
            targets: filteredTargets,
            buildPayload: (target) => params.strategy.buildPendingPayload({
                cfg,
                request,
                target,
                routeRequest,
                nowMs: params.nowMs(),
            }),
            beforeDeliver: async (target, payload) => {
                const channel = (0, message_channel_js_1.normalizeMessageChannel)(target.channel) ?? target.channel;
                if (!channel) {
                    return;
                }
                await (0, index_js_1.getLoadedChannelPlugin)(channel)?.outbound?.beforeDeliverPayload?.({
                    cfg,
                    target,
                    payload,
                    hint: {
                        kind: "approval-pending",
                        approvalKind: params.strategy.kind,
                    },
                });
            },
            deliver: params.deliver,
            shouldSend: () => pending.get(requestId) === pendingEntry,
        }).catch((err) => {
            log.error(`${params.strategy.kind} approvals: failed to deliver request ${requestId}: ${String(err)}`);
        });
        return true;
    };
    const handleResolved = async (resolved) => {
        const resolvedId = params.strategy.getResolvedId(resolved);
        const entry = pending.get(resolvedId);
        if (entry?.timeoutId) {
            clearTimeout(entry.timeoutId);
        }
        if (entry) {
            pending.delete(resolvedId);
        }
        const cfg = params.getConfig();
        let targets = entry?.targets;
        if (!targets) {
            const routeRequest = params.strategy.getRouteRequestFromResolved(resolved);
            if (routeRequest) {
                const config = params.strategy.config(cfg);
                targets = [
                    ...(shouldForwardRoute({ config, routeRequest })
                        ? await resolveForwardTargets({
                            cfg,
                            config,
                            routeRequest,
                            resolveSessionTarget: params.resolveSessionTarget,
                        })
                        : []),
                ].filter((target) => !shouldSkipForwardingFallback({
                    approvalKind: params.strategy.kind,
                    target,
                    cfg,
                    routeRequest,
                }));
            }
        }
        if (!targets?.length) {
            return;
        }
        await deliverToTargets({
            cfg,
            targets,
            buildPayload: (target) => params.strategy.buildResolvedPayload({
                cfg,
                resolved,
                target,
                routeRequest: entry?.routeRequest ??
                    params.strategy.getRouteRequestFromResolved(resolved) ??
                    {},
            }),
            deliver: params.deliver,
        });
    };
    const stop = () => {
        for (const entry of pending.values()) {
            if (entry.timeoutId) {
                clearTimeout(entry.timeoutId);
            }
        }
        pending.clear();
    };
    return { handleRequested, handleResolved, stop };
}
function createApprovalStrategy(params) {
    return {
        kind: params.kind,
        config: params.config,
        getRequestId: (request) => request.id,
        getResolvedId: (resolved) => resolved.id,
        getExpiresAtMs: (request) => request.expiresAtMs,
        getRouteRequestFromRequest: (request) => extractApprovalRouteRequest(request.request) ?? {},
        getRouteRequestFromResolved: (resolved) => extractApprovalRouteRequest(resolved.request),
        buildExpiredText: params.buildExpiredText,
        buildPendingPayload: params.buildPendingPayload,
        buildResolvedPayload: params.buildResolvedPayload,
    };
}
const execApprovalStrategy = createApprovalStrategy({
    kind: "exec",
    config: (cfg) => cfg.approvals?.exec,
    buildExpiredText: buildExpiredMessage,
    buildPendingPayload: ({ cfg, request, target, nowMs }) => buildExecPendingPayload({
        cfg,
        request,
        target,
        nowMs,
    }),
    buildResolvedPayload: ({ cfg, resolved, target }) => buildExecResolvedPayload({
        cfg,
        resolved,
        target,
    }),
});
const pluginApprovalStrategy = createApprovalStrategy({
    kind: "plugin",
    config: (cfg) => cfg.approvals?.plugin,
    buildExpiredText: plugin_approvals_js_1.buildPluginApprovalExpiredMessage,
    buildPendingPayload: ({ cfg, request, target, nowMs }) => buildPluginPendingPayload({
        cfg,
        request,
        target,
        nowMs,
    }),
    buildResolvedPayload: ({ cfg, resolved, target }) => buildPluginResolvedPayload({
        cfg,
        resolved,
        target,
    }),
});
function createExecApprovalForwarder(deps = {}) {
    const getConfig = deps.getConfig ?? config_js_1.loadConfig;
    const deliver = deps.deliver ??
        (async (params) => {
            const { deliverOutboundPayloads } = await loadExecApprovalForwarderRuntime();
            return deliverOutboundPayloads(params);
        });
    const nowMs = deps.nowMs ?? Date.now;
    const resolveSessionTarget = deps.resolveSessionTarget ?? defaultResolveSessionTarget;
    const execHandlers = createApprovalHandlers({
        strategy: execApprovalStrategy,
        getConfig,
        deliver,
        nowMs,
        resolveSessionTarget,
    });
    const pluginHandlers = createApprovalHandlers({
        strategy: pluginApprovalStrategy,
        getConfig,
        deliver,
        nowMs,
        resolveSessionTarget,
    });
    return {
        handleRequested: execHandlers.handleRequested,
        handleResolved: execHandlers.handleResolved,
        handlePluginApprovalRequested: pluginHandlers.handleRequested,
        handlePluginApprovalResolved: pluginHandlers.handleResolved,
        stop: () => {
            execHandlers.stop();
            pluginHandlers.stop();
        },
    };
}
function shouldForwardExecApproval(params) {
    return shouldForwardRoute({
        config: params.config,
        routeRequest: execApprovalStrategy.getRouteRequestFromRequest(params.request),
    });
}
