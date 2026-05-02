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
exports.nodeHandlers = exports.NODE_WAKE_RECONNECT_POLL_MS = exports.NODE_WAKE_RECONNECT_RETRY_WAIT_MS = exports.NODE_WAKE_RECONNECT_WAIT_MS = void 0;
exports.maybeWakeNodeWithApns = maybeWakeNodeWithApns;
exports.maybeSendNodeWakeNudge = maybeSendNodeWakeNudge;
exports.waitForNodeReconnect = waitForNodeReconnect;
exports.clearNodeWakeState = clearNodeWakeState;
const node_crypto_1 = require("node:crypto");
const config_js_1 = require("../../config/config.js");
const device_pairing_js_1 = require("../../infra/device-pairing.js");
const errors_js_1 = require("../../infra/errors.js");
const node_pairing_js_1 = require("../../infra/node-pairing.js");
const push_apns_js_1 = require("../../infra/push-apns.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const canvas_capability_js_1 = require("../canvas-capability.js");
const node_catalog_js_1 = require("../node-catalog.js");
const node_command_policy_js_1 = require("../node-command-policy.js");
const node_invoke_sanitize_js_1 = require("../node-invoke-sanitize.js");
const index_js_1 = require("../protocol/index.js");
const nodes_handlers_invoke_result_js_1 = require("./nodes.handlers.invoke-result.js");
const nodes_helpers_js_1 = require("./nodes.helpers.js");
exports.NODE_WAKE_RECONNECT_WAIT_MS = 3000;
exports.NODE_WAKE_RECONNECT_RETRY_WAIT_MS = 12000;
exports.NODE_WAKE_RECONNECT_POLL_MS = 150;
const NODE_WAKE_THROTTLE_MS = 15000;
const NODE_WAKE_NUDGE_THROTTLE_MS = 10 * 60000;
const NODE_PENDING_ACTION_TTL_MS = 10 * 60000;
const NODE_PENDING_ACTION_MAX_PER_NODE = 64;
const nodeWakeById = new Map();
const nodeWakeNudgeById = new Map();
const pendingNodeActionsById = new Map();
function normalizeBrowserProxyPath(value) {
    const trimmed = value.trim();
    if (!trimmed) {
        return trimmed;
    }
    const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
    if (withLeadingSlash.length <= 1) {
        return withLeadingSlash;
    }
    return withLeadingSlash.replace(/\/+$/, "");
}
function isPersistentBrowserProxyMutation(method, path) {
    const normalizedPath = normalizeBrowserProxyPath(path);
    if (method === "POST" &&
        (normalizedPath === "/profiles/create" || normalizedPath === "/reset-profile")) {
        return true;
    }
    return method === "DELETE" && /^\/profiles\/[^/]+$/.test(normalizedPath);
}
function isForbiddenBrowserProxyMutation(params) {
    if (!params || typeof params !== "object") {
        return false;
    }
    const candidate = params;
    const method = ((0, string_coerce_js_1.normalizeOptionalString)(candidate.method) ?? "").toUpperCase();
    const path = (0, string_coerce_js_1.normalizeOptionalString)(candidate.path) ?? "";
    return Boolean(method && path && isPersistentBrowserProxyMutation(method, path));
}
async function resolveDirectNodePushConfig() {
    const auth = await (0, push_apns_js_1.resolveApnsAuthConfigFromEnv)(process.env);
    return auth.ok
        ? { ok: true, auth: auth.value }
        : { ok: false, error: auth.error };
}
function resolveRelayNodePushConfig() {
    const relay = (0, push_apns_js_1.resolveApnsRelayConfigFromEnv)(process.env, (0, config_js_1.loadConfig)().gateway);
    return relay.ok
        ? { ok: true, relayConfig: relay.value }
        : { ok: false, error: relay.error };
}
async function clearStaleApnsRegistrationIfNeeded(registration, nodeId, params) {
    if (!(0, push_apns_js_1.shouldClearStoredApnsRegistration)({
        registration,
        result: params,
    })) {
        return;
    }
    await (0, push_apns_js_1.clearApnsRegistrationIfCurrent)({
        nodeId,
        registration,
    });
}
async function delayMs(ms) {
    await new Promise((resolve) => setTimeout(resolve, ms));
}
function isForegroundRestrictedIosCommand(command) {
    return (command === "canvas.present" ||
        command === "canvas.navigate" ||
        command.startsWith("canvas.") ||
        command.startsWith("camera.") ||
        command.startsWith("screen.") ||
        command.startsWith("talk."));
}
function shouldQueueAsPendingForegroundAction(params) {
    const platform = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.platform);
    if (!platform.startsWith("ios") && !platform.startsWith("ipados")) {
        return false;
    }
    if (!isForegroundRestrictedIosCommand(params.command)) {
        return false;
    }
    const error = params.error && typeof params.error === "object"
        ? params.error
        : null;
    const code = (0, string_coerce_js_1.normalizeOptionalString)(error?.code)?.toUpperCase() ?? "";
    const message = (0, string_coerce_js_1.normalizeOptionalString)(error?.message)?.toUpperCase() ?? "";
    return code === "NODE_BACKGROUND_UNAVAILABLE" || message.includes("BACKGROUND_UNAVAILABLE");
}
function prunePendingNodeActions(nodeId, nowMs) {
    const queue = pendingNodeActionsById.get(nodeId) ?? [];
    const minTimestampMs = nowMs - NODE_PENDING_ACTION_TTL_MS;
    const live = queue.filter((entry) => entry.enqueuedAtMs >= minTimestampMs);
    if (live.length === 0) {
        pendingNodeActionsById.delete(nodeId);
        return [];
    }
    pendingNodeActionsById.set(nodeId, live);
    return live;
}
function enqueuePendingNodeAction(params) {
    const nowMs = Date.now();
    const queue = prunePendingNodeActions(params.nodeId, nowMs);
    const existing = queue.find((entry) => entry.idempotencyKey === params.idempotencyKey);
    if (existing) {
        return existing;
    }
    const entry = {
        id: (0, node_crypto_1.randomUUID)(),
        nodeId: params.nodeId,
        command: params.command,
        paramsJSON: params.paramsJSON,
        idempotencyKey: params.idempotencyKey,
        enqueuedAtMs: nowMs,
    };
    queue.push(entry);
    if (queue.length > NODE_PENDING_ACTION_MAX_PER_NODE) {
        queue.splice(0, queue.length - NODE_PENDING_ACTION_MAX_PER_NODE);
    }
    pendingNodeActionsById.set(params.nodeId, queue);
    return entry;
}
function listPendingNodeActions(nodeId) {
    return prunePendingNodeActions(nodeId, Date.now());
}
function resolveAllowedPendingNodeActions(params) {
    const pending = listPendingNodeActions(params.nodeId);
    if (pending.length === 0) {
        return pending;
    }
    const connect = params.client?.connect;
    const declaredCommands = Array.isArray(connect?.commands) ? connect.commands : [];
    const allowlist = (0, node_command_policy_js_1.resolveNodeCommandAllowlist)((0, config_js_1.loadConfig)(), {
        platform: connect?.client?.platform,
        deviceFamily: connect?.client?.deviceFamily,
    });
    const allowed = pending.filter((entry) => {
        const result = (0, node_command_policy_js_1.isNodeCommandAllowed)({
            command: entry.command,
            declaredCommands,
            allowlist,
        });
        return result.ok;
    });
    if (allowed.length !== pending.length) {
        if (allowed.length === 0) {
            pendingNodeActionsById.delete(params.nodeId);
        }
        else {
            pendingNodeActionsById.set(params.nodeId, allowed);
        }
    }
    return allowed;
}
function ackPendingNodeActions(nodeId, ids) {
    if (ids.length === 0) {
        return listPendingNodeActions(nodeId);
    }
    const pending = prunePendingNodeActions(nodeId, Date.now());
    const idSet = new Set(ids);
    const remaining = pending.filter((entry) => !idSet.has(entry.id));
    if (remaining.length === 0) {
        pendingNodeActionsById.delete(nodeId);
        return [];
    }
    pendingNodeActionsById.set(nodeId, remaining);
    return remaining;
}
function toPendingParamsJSON(params) {
    if (params === undefined) {
        return undefined;
    }
    try {
        return JSON.stringify(params);
    }
    catch {
        return undefined;
    }
}
async function maybeWakeNodeWithApns(nodeId, opts) {
    const state = nodeWakeById.get(nodeId) ?? { lastWakeAtMs: 0 };
    nodeWakeById.set(nodeId, state);
    if (state.inFlight) {
        return await state.inFlight;
    }
    const now = Date.now();
    const force = opts?.force === true;
    if (!force && state.lastWakeAtMs > 0 && now - state.lastWakeAtMs < NODE_WAKE_THROTTLE_MS) {
        return { available: true, throttled: true, path: "throttled", durationMs: 0 };
    }
    state.inFlight = (async () => {
        const startedAtMs = Date.now();
        const withDuration = (attempt) => ({
            ...attempt,
            durationMs: Math.max(0, Date.now() - startedAtMs),
        });
        try {
            const registration = await (0, push_apns_js_1.loadApnsRegistration)(nodeId);
            if (!registration) {
                return withDuration({ available: false, throttled: false, path: "no-registration" });
            }
            let wakeResult;
            if (registration.transport === "relay") {
                const relay = resolveRelayNodePushConfig();
                if (!relay.ok) {
                    return withDuration({
                        available: false,
                        throttled: false,
                        path: "no-auth",
                        apnsReason: relay.error,
                    });
                }
                state.lastWakeAtMs = Date.now();
                wakeResult = await (0, push_apns_js_1.sendApnsBackgroundWake)({
                    registration,
                    nodeId,
                    wakeReason: opts?.wakeReason ?? "node.invoke",
                    relayConfig: relay.relayConfig,
                });
            }
            else {
                const auth = await resolveDirectNodePushConfig();
                if (!auth.ok) {
                    return withDuration({
                        available: false,
                        throttled: false,
                        path: "no-auth",
                        apnsReason: auth.error,
                    });
                }
                state.lastWakeAtMs = Date.now();
                wakeResult = await (0, push_apns_js_1.sendApnsBackgroundWake)({
                    registration,
                    nodeId,
                    wakeReason: opts?.wakeReason ?? "node.invoke",
                    auth: auth.auth,
                });
            }
            await clearStaleApnsRegistrationIfNeeded(registration, nodeId, wakeResult);
            if (!wakeResult.ok) {
                return withDuration({
                    available: true,
                    throttled: false,
                    path: "send-error",
                    apnsStatus: wakeResult.status,
                    apnsReason: wakeResult.reason,
                });
            }
            return withDuration({
                available: true,
                throttled: false,
                path: "sent",
                apnsStatus: wakeResult.status,
                apnsReason: wakeResult.reason,
            });
        }
        catch (err) {
            // Best-effort wake only.
            const message = (0, errors_js_1.formatErrorMessage)(err);
            if (state.lastWakeAtMs === 0) {
                return withDuration({
                    available: false,
                    throttled: false,
                    path: "send-error",
                    apnsReason: message,
                });
            }
            return withDuration({
                available: true,
                throttled: false,
                path: "send-error",
                apnsReason: message,
            });
        }
    })();
    try {
        return await state.inFlight;
    }
    finally {
        state.inFlight = undefined;
    }
}
async function maybeSendNodeWakeNudge(nodeId) {
    const startedAtMs = Date.now();
    const withDuration = (attempt) => ({
        ...attempt,
        durationMs: Math.max(0, Date.now() - startedAtMs),
    });
    const lastNudgeAtMs = nodeWakeNudgeById.get(nodeId) ?? 0;
    if (lastNudgeAtMs > 0 && Date.now() - lastNudgeAtMs < NODE_WAKE_NUDGE_THROTTLE_MS) {
        return withDuration({ sent: false, throttled: true, reason: "throttled" });
    }
    const registration = await (0, push_apns_js_1.loadApnsRegistration)(nodeId);
    if (!registration) {
        return withDuration({ sent: false, throttled: false, reason: "no-registration" });
    }
    try {
        let result;
        if (registration.transport === "relay") {
            const relay = resolveRelayNodePushConfig();
            if (!relay.ok) {
                return withDuration({
                    sent: false,
                    throttled: false,
                    reason: "no-auth",
                    apnsReason: relay.error,
                });
            }
            result = await (0, push_apns_js_1.sendApnsAlert)({
                registration,
                nodeId,
                title: "OpenClaw needs a quick reopen",
                body: "Tap to reopen OpenClaw and restore the node connection.",
                relayConfig: relay.relayConfig,
            });
        }
        else {
            const auth = await resolveDirectNodePushConfig();
            if (!auth.ok) {
                return withDuration({
                    sent: false,
                    throttled: false,
                    reason: "no-auth",
                    apnsReason: auth.error,
                });
            }
            result = await (0, push_apns_js_1.sendApnsAlert)({
                registration,
                nodeId,
                title: "OpenClaw needs a quick reopen",
                body: "Tap to reopen OpenClaw and restore the node connection.",
                auth: auth.auth,
            });
        }
        await clearStaleApnsRegistrationIfNeeded(registration, nodeId, result);
        if (!result.ok) {
            return withDuration({
                sent: false,
                throttled: false,
                reason: "apns-not-ok",
                apnsStatus: result.status,
                apnsReason: result.reason,
            });
        }
        nodeWakeNudgeById.set(nodeId, Date.now());
        return withDuration({
            sent: true,
            throttled: false,
            reason: "sent",
            apnsStatus: result.status,
            apnsReason: result.reason,
        });
    }
    catch (err) {
        const message = (0, errors_js_1.formatErrorMessage)(err);
        return withDuration({
            sent: false,
            throttled: false,
            reason: "send-error",
            apnsReason: message,
        });
    }
}
async function waitForNodeReconnect(params) {
    const timeoutMs = Math.max(250, params.timeoutMs ?? exports.NODE_WAKE_RECONNECT_WAIT_MS);
    const pollMs = Math.max(50, params.pollMs ?? exports.NODE_WAKE_RECONNECT_POLL_MS);
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (params.context.nodeRegistry.get(params.nodeId)) {
            return true;
        }
        await delayMs(pollMs);
    }
    return Boolean(params.context.nodeRegistry.get(params.nodeId));
}
/**
 * Remove cached wake/nudge state for a node that has disconnected.
 * Called from the WS close handler to prevent unbounded growth.
 */
function clearNodeWakeState(nodeId) {
    nodeWakeById.delete(nodeId);
    nodeWakeNudgeById.delete(nodeId);
}
exports.nodeHandlers = {
    "node.pair.request": async ({ params, respond, context }) => {
        if (!(0, index_js_1.validateNodePairRequestParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "node.pair.request",
                validator: index_js_1.validateNodePairRequestParams,
            });
            return;
        }
        const p = params;
        await (0, nodes_helpers_js_1.respondUnavailableOnThrow)(respond, async () => {
            const result = await (0, node_pairing_js_1.requestNodePairing)({
                nodeId: p.nodeId,
                displayName: p.displayName,
                platform: p.platform,
                version: p.version,
                coreVersion: p.coreVersion,
                uiVersion: p.uiVersion,
                deviceFamily: p.deviceFamily,
                modelIdentifier: p.modelIdentifier,
                caps: p.caps,
                commands: p.commands,
                permissions: p.permissions,
                remoteIp: p.remoteIp,
                silent: p.silent,
            });
            if (result.status === "pending" && result.created) {
                context.broadcast("node.pair.requested", result.request, {
                    dropIfSlow: true,
                });
            }
            respond(true, result, undefined);
        });
    },
    "node.pair.list": async ({ params, respond }) => {
        if (!(0, index_js_1.validateNodePairListParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "node.pair.list",
                validator: index_js_1.validateNodePairListParams,
            });
            return;
        }
        await (0, nodes_helpers_js_1.respondUnavailableOnThrow)(respond, async () => {
            const list = await (0, node_pairing_js_1.listNodePairing)();
            respond(true, list, undefined);
        });
    },
    "node.pair.approve": async ({ params, respond, context, client }) => {
        if (!(0, index_js_1.validateNodePairApproveParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "node.pair.approve",
                validator: index_js_1.validateNodePairApproveParams,
            });
            return;
        }
        const { requestId } = params;
        // Intentionally fail closed for RPC callers without an explicit scoped session.
        const callerScopes = Array.isArray(client?.connect?.scopes) ? client.connect.scopes : [];
        await (0, nodes_helpers_js_1.respondUnavailableOnThrow)(respond, async () => {
            const approved = await (0, node_pairing_js_1.approveNodePairing)(requestId, { callerScopes });
            if (!approved) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "unknown requestId"));
                return;
            }
            if ("status" in approved && approved.status === "forbidden") {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `missing scope: ${approved.missingScope}`));
                return;
            }
            if (!("node" in approved)) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "unknown requestId"));
                return;
            }
            const approvedNode = approved.node;
            context.broadcast("node.pair.resolved", {
                requestId,
                nodeId: approvedNode.nodeId,
                decision: "approved",
                ts: Date.now(),
            }, { dropIfSlow: true });
            respond(true, approved, undefined);
        });
    },
    "node.pair.reject": async ({ params, respond, context }) => {
        if (!(0, index_js_1.validateNodePairRejectParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "node.pair.reject",
                validator: index_js_1.validateNodePairRejectParams,
            });
            return;
        }
        const { requestId } = params;
        await (0, nodes_helpers_js_1.respondUnavailableOnThrow)(respond, async () => {
            const rejected = await (0, node_pairing_js_1.rejectNodePairing)(requestId);
            if (!rejected) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "unknown requestId"));
                return;
            }
            context.broadcast("node.pair.resolved", {
                requestId,
                nodeId: rejected.nodeId,
                decision: "rejected",
                ts: Date.now(),
            }, { dropIfSlow: true });
            respond(true, rejected, undefined);
        });
    },
    "node.pair.verify": async ({ params, respond }) => {
        if (!(0, index_js_1.validateNodePairVerifyParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "node.pair.verify",
                validator: index_js_1.validateNodePairVerifyParams,
            });
            return;
        }
        const { nodeId, token } = params;
        await (0, nodes_helpers_js_1.respondUnavailableOnThrow)(respond, async () => {
            const result = await (0, node_pairing_js_1.verifyNodeToken)(nodeId, token);
            respond(true, result, undefined);
        });
    },
    "node.rename": async ({ params, respond }) => {
        if (!(0, index_js_1.validateNodeRenameParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "node.rename",
                validator: index_js_1.validateNodeRenameParams,
            });
            return;
        }
        const { nodeId, displayName } = params;
        await (0, nodes_helpers_js_1.respondUnavailableOnThrow)(respond, async () => {
            const trimmed = displayName.trim();
            if (!trimmed) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "displayName required"));
                return;
            }
            const updated = await (0, node_pairing_js_1.renamePairedNode)(nodeId, trimmed);
            if (!updated) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "unknown nodeId"));
                return;
            }
            respond(true, { nodeId: updated.nodeId, displayName: updated.displayName }, undefined);
        });
    },
    "node.list": async ({ params, respond, context }) => {
        if (!(0, index_js_1.validateNodeListParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "node.list",
                validator: index_js_1.validateNodeListParams,
            });
            return;
        }
        await (0, nodes_helpers_js_1.respondUnavailableOnThrow)(respond, async () => {
            const [devicePairing, nodePairing] = await Promise.all([
                (0, device_pairing_js_1.listDevicePairing)(),
                (0, node_pairing_js_1.listNodePairing)(),
            ]);
            const catalog = (0, node_catalog_js_1.createKnownNodeCatalog)({
                pairedDevices: devicePairing.paired,
                pairedNodes: nodePairing.paired,
                connectedNodes: context.nodeRegistry.listConnected(),
            });
            const nodes = (0, node_catalog_js_1.listKnownNodes)(catalog);
            respond(true, { ts: Date.now(), nodes }, undefined);
        });
    },
    "node.describe": async ({ params, respond, context }) => {
        if (!(0, index_js_1.validateNodeDescribeParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "node.describe",
                validator: index_js_1.validateNodeDescribeParams,
            });
            return;
        }
        const { nodeId } = params;
        const id = (0, string_coerce_js_1.normalizeOptionalString)(nodeId) ?? "";
        if (!id) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "nodeId required"));
            return;
        }
        await (0, nodes_helpers_js_1.respondUnavailableOnThrow)(respond, async () => {
            const [devicePairing, nodePairing] = await Promise.all([
                (0, device_pairing_js_1.listDevicePairing)(),
                (0, node_pairing_js_1.listNodePairing)(),
            ]);
            const catalog = (0, node_catalog_js_1.createKnownNodeCatalog)({
                pairedDevices: devicePairing.paired,
                pairedNodes: nodePairing.paired,
                connectedNodes: context.nodeRegistry.listConnected(),
            });
            const node = (0, node_catalog_js_1.getKnownNode)(catalog, id);
            if (!node) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "unknown nodeId"));
                return;
            }
            respond(true, { ts: Date.now(), ...node }, undefined);
        });
    },
    "node.canvas.capability.refresh": async ({ params, respond, client }) => {
        if (!(0, index_js_1.validateNodeListParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "node.canvas.capability.refresh",
                validator: index_js_1.validateNodeListParams,
            });
            return;
        }
        const baseCanvasHostUrl = (0, string_coerce_js_1.normalizeOptionalString)(client?.canvasHostUrl) ?? "";
        if (!baseCanvasHostUrl) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, "canvas host unavailable for this node session"));
            return;
        }
        const canvasCapability = (0, canvas_capability_js_1.mintCanvasCapabilityToken)();
        const canvasCapabilityExpiresAtMs = Date.now() + canvas_capability_js_1.CANVAS_CAPABILITY_TTL_MS;
        const scopedCanvasHostUrl = (0, canvas_capability_js_1.buildCanvasScopedHostUrl)(baseCanvasHostUrl, canvasCapability);
        if (!scopedCanvasHostUrl) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, "failed to mint scoped canvas host URL"));
            return;
        }
        if (client) {
            client.canvasCapability = canvasCapability;
            client.canvasCapabilityExpiresAtMs = canvasCapabilityExpiresAtMs;
        }
        respond(true, {
            canvasCapability,
            canvasCapabilityExpiresAtMs,
            canvasHostUrl: scopedCanvasHostUrl,
        }, undefined);
    },
    "node.pending.pull": async ({ params, respond, client }) => {
        if (!(0, index_js_1.validateNodeListParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "node.pending.pull",
                validator: index_js_1.validateNodeListParams,
            });
            return;
        }
        const nodeId = client?.connect?.device?.id ?? client?.connect?.client?.id;
        const trimmedNodeId = (0, string_coerce_js_1.normalizeOptionalString)(nodeId) ?? "";
        if (!trimmedNodeId) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "nodeId required"));
            return;
        }
        const pending = resolveAllowedPendingNodeActions({ nodeId: trimmedNodeId, client });
        respond(true, {
            nodeId: trimmedNodeId,
            actions: pending.map((entry) => ({
                id: entry.id,
                command: entry.command,
                paramsJSON: entry.paramsJSON ?? null,
                enqueuedAtMs: entry.enqueuedAtMs,
            })),
        }, undefined);
    },
    "node.pending.ack": async ({ params, respond, client }) => {
        if (!(0, index_js_1.validateNodePendingAckParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "node.pending.ack",
                validator: index_js_1.validateNodePendingAckParams,
            });
            return;
        }
        const nodeId = client?.connect?.device?.id ?? client?.connect?.client?.id;
        const trimmedNodeId = (0, string_coerce_js_1.normalizeOptionalString)(nodeId) ?? "";
        if (!trimmedNodeId) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "nodeId required"));
            return;
        }
        const ackIds = Array.from(new Set((params.ids ?? []).map((value) => (0, string_coerce_js_1.normalizeOptionalString)(value) ?? "").filter(Boolean)));
        const remaining = ackPendingNodeActions(trimmedNodeId, ackIds);
        respond(true, {
            nodeId: trimmedNodeId,
            ackedIds: ackIds,
            remainingCount: remaining.length,
        }, undefined);
    },
    "node.invoke": async ({ params, respond, context, client, req }) => {
        if (!(0, index_js_1.validateNodeInvokeParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "node.invoke",
                validator: index_js_1.validateNodeInvokeParams,
            });
            return;
        }
        const p = params;
        const nodeId = (0, string_coerce_js_1.normalizeOptionalString)(p.nodeId) ?? "";
        const command = (0, string_coerce_js_1.normalizeOptionalString)(p.command) ?? "";
        if (!nodeId || !command) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "nodeId and command required"));
            return;
        }
        if (command === "system.execApprovals.get" || command === "system.execApprovals.set") {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "node.invoke does not allow system.execApprovals.*; use exec.approvals.node.*", { details: { command } }));
            return;
        }
        if (command === "browser.proxy" && isForbiddenBrowserProxyMutation(p.params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "node.invoke cannot mutate persistent browser profiles via browser.proxy", { details: { command } }));
            return;
        }
        await (0, nodes_helpers_js_1.respondUnavailableOnThrow)(respond, async () => {
            let nodeSession = context.nodeRegistry.get(nodeId);
            if (!nodeSession) {
                const wakeReqId = req.id;
                const wakeFlowStartedAtMs = Date.now();
                context.logGateway.info(`node wake start node=${nodeId} req=${wakeReqId} command=${command}`);
                const wake = await maybeWakeNodeWithApns(nodeId);
                context.logGateway.info(`node wake stage=wake1 node=${nodeId} req=${wakeReqId} ` +
                    `available=${wake.available} throttled=${wake.throttled} ` +
                    `path=${wake.path} durationMs=${wake.durationMs} ` +
                    `apnsStatus=${wake.apnsStatus ?? -1} apnsReason=${wake.apnsReason ?? "-"}`);
                if (wake.available) {
                    const waitStartedAtMs = Date.now();
                    const waitTimeoutMs = exports.NODE_WAKE_RECONNECT_WAIT_MS;
                    const reconnected = await waitForNodeReconnect({
                        nodeId,
                        context,
                        timeoutMs: waitTimeoutMs,
                    });
                    const waitDurationMs = Math.max(0, Date.now() - waitStartedAtMs);
                    context.logGateway.info(`node wake stage=wait1 node=${nodeId} req=${wakeReqId} ` +
                        `reconnected=${reconnected} timeoutMs=${waitTimeoutMs} durationMs=${waitDurationMs}`);
                }
                nodeSession = context.nodeRegistry.get(nodeId);
                if (!nodeSession && wake.available) {
                    const retryWake = await maybeWakeNodeWithApns(nodeId, { force: true });
                    context.logGateway.info(`node wake stage=wake2 node=${nodeId} req=${wakeReqId} force=true ` +
                        `available=${retryWake.available} throttled=${retryWake.throttled} ` +
                        `path=${retryWake.path} durationMs=${retryWake.durationMs} ` +
                        `apnsStatus=${retryWake.apnsStatus ?? -1} apnsReason=${retryWake.apnsReason ?? "-"}`);
                    if (retryWake.available) {
                        const waitStartedAtMs = Date.now();
                        const waitTimeoutMs = exports.NODE_WAKE_RECONNECT_RETRY_WAIT_MS;
                        const reconnected = await waitForNodeReconnect({
                            nodeId,
                            context,
                            timeoutMs: waitTimeoutMs,
                        });
                        const waitDurationMs = Math.max(0, Date.now() - waitStartedAtMs);
                        context.logGateway.info(`node wake stage=wait2 node=${nodeId} req=${wakeReqId} ` +
                            `reconnected=${reconnected} timeoutMs=${waitTimeoutMs} durationMs=${waitDurationMs}`);
                    }
                    nodeSession = context.nodeRegistry.get(nodeId);
                }
                if (!nodeSession) {
                    const totalDurationMs = Math.max(0, Date.now() - wakeFlowStartedAtMs);
                    const nudge = await maybeSendNodeWakeNudge(nodeId);
                    context.logGateway.info(`node wake nudge node=${nodeId} req=${wakeReqId} sent=${nudge.sent} ` +
                        `throttled=${nudge.throttled} reason=${nudge.reason} durationMs=${nudge.durationMs} ` +
                        `apnsStatus=${nudge.apnsStatus ?? -1} apnsReason=${nudge.apnsReason ?? "-"}`);
                    context.logGateway.warn(`node wake done node=${nodeId} req=${wakeReqId} connected=false ` +
                        `reason=not_connected totalMs=${totalDurationMs}`);
                    respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, "node not connected", {
                        details: { code: "NOT_CONNECTED" },
                    }));
                    return;
                }
                const totalDurationMs = Math.max(0, Date.now() - wakeFlowStartedAtMs);
                context.logGateway.info(`node wake done node=${nodeId} req=${wakeReqId} connected=true totalMs=${totalDurationMs}`);
            }
            const cfg = (0, config_js_1.loadConfig)();
            const allowlist = (0, node_command_policy_js_1.resolveNodeCommandAllowlist)(cfg, nodeSession);
            const allowed = (0, node_command_policy_js_1.isNodeCommandAllowed)({
                command,
                declaredCommands: nodeSession.commands,
                allowlist,
            });
            if (!allowed.ok) {
                const hint = buildNodeCommandRejectionHint(allowed.reason, command, nodeSession);
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, hint, {
                    details: { reason: allowed.reason, command },
                }));
                return;
            }
            const forwardedParams = (0, node_invoke_sanitize_js_1.sanitizeNodeInvokeParamsForForwarding)({
                nodeId,
                command,
                rawParams: p.params,
                client,
                execApprovalManager: context.execApprovalManager,
            });
            if (!forwardedParams.ok) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, forwardedParams.message, {
                    details: forwardedParams.details ?? null,
                }));
                return;
            }
            const res = await context.nodeRegistry.invoke({
                nodeId,
                command,
                params: forwardedParams.params,
                timeoutMs: p.timeoutMs,
                idempotencyKey: p.idempotencyKey,
            });
            if (!res.ok) {
                if (shouldQueueAsPendingForegroundAction({
                    platform: nodeSession.platform,
                    command,
                    error: res.error,
                })) {
                    const paramsJSON = toPendingParamsJSON(forwardedParams.params);
                    const queued = enqueuePendingNodeAction({
                        nodeId,
                        command,
                        paramsJSON,
                        idempotencyKey: p.idempotencyKey,
                    });
                    const wake = await maybeWakeNodeWithApns(nodeId);
                    context.logGateway.info(`node pending queued node=${nodeId} req=${req.id} command=${command} ` +
                        `queuedId=${queued.id} wakePath=${wake.path} wakeAvailable=${wake.available}`);
                    respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, "node command queued until iOS returns to foreground", {
                        retryable: true,
                        details: {
                            code: "QUEUED_UNTIL_FOREGROUND",
                            queuedActionId: queued.id,
                            nodeId,
                            command,
                            wake: {
                                path: wake.path,
                                available: wake.available,
                                throttled: wake.throttled,
                                apnsStatus: wake.apnsStatus,
                                apnsReason: wake.apnsReason,
                            },
                            nodeError: res.error ?? null,
                        },
                    }));
                    return;
                }
                if (!(0, nodes_helpers_js_1.respondUnavailableOnNodeInvokeError)(respond, res)) {
                    return;
                }
                return;
            }
            const payload = res.payloadJSON ? (0, nodes_helpers_js_1.safeParseJson)(res.payloadJSON) : res.payload;
            respond(true, {
                ok: true,
                nodeId,
                command,
                payload,
                payloadJSON: res.payloadJSON ?? null,
            }, undefined);
        });
    },
    "node.invoke.result": nodes_handlers_invoke_result_js_1.handleNodeInvokeResult,
    "node.event": async ({ params, respond, context, client }) => {
        if (!(0, index_js_1.validateNodeEventParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "node.event",
                validator: index_js_1.validateNodeEventParams,
            });
            return;
        }
        const p = params;
        const payloadJSON = typeof p.payloadJSON === "string"
            ? p.payloadJSON
            : p.payload !== undefined
                ? JSON.stringify(p.payload)
                : null;
        await (0, nodes_helpers_js_1.respondUnavailableOnThrow)(respond, async () => {
            const { handleNodeEvent } = await Promise.resolve().then(() => __importStar(require("../server-node-events.js")));
            const nodeId = client?.connect?.device?.id ?? client?.connect?.client?.id ?? "node";
            const nodeContext = {
                deps: context.deps,
                broadcast: context.broadcast,
                nodeSendToSession: context.nodeSendToSession,
                nodeSubscribe: context.nodeSubscribe,
                nodeUnsubscribe: context.nodeUnsubscribe,
                broadcastVoiceWakeChanged: context.broadcastVoiceWakeChanged,
                addChatRun: context.addChatRun,
                removeChatRun: context.removeChatRun,
                chatAbortControllers: context.chatAbortControllers,
                chatAbortedRuns: context.chatAbortedRuns,
                chatRunBuffers: context.chatRunBuffers,
                chatDeltaSentAt: context.chatDeltaSentAt,
                dedupe: context.dedupe,
                agentRunSeq: context.agentRunSeq,
                getHealthCache: context.getHealthCache,
                refreshHealthSnapshot: context.refreshHealthSnapshot,
                loadGatewayModelCatalog: context.loadGatewayModelCatalog,
                logGateway: { warn: context.logGateway.warn },
            };
            await handleNodeEvent(nodeContext, nodeId, {
                event: p.event,
                payloadJSON,
            });
            respond(true, { ok: true }, undefined);
        });
    },
};
function buildNodeCommandRejectionHint(reason, command, node) {
    const platform = node?.platform ?? "unknown";
    if (reason === "command not declared by node") {
        return `node command not allowed: the node (platform: ${platform}) does not support "${command}"`;
    }
    if (reason === "command not allowlisted") {
        return `node command not allowed: "${command}" is not in the allowlist for platform "${platform}"`;
    }
    if (reason === "node did not declare commands") {
        return `node command not allowed: the node did not declare any supported commands`;
    }
    return `node command not allowed: ${reason}`;
}
