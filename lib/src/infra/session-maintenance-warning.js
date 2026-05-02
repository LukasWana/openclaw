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
exports.__testing = void 0;
exports.deliverSessionMaintenanceWarning = deliverSessionMaintenanceWarning;
const subsystem_js_1 = require("../logging/subsystem.js");
const delivery_context_shared_js_1 = require("../utils/delivery-context.shared.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const session_context_js_1 = require("./outbound/session-context.js");
const system_events_js_1 = require("./system-events.js");
const warnedContexts = new Map();
const log = (0, subsystem_js_1.createSubsystemLogger)("session-maintenance-warning");
let deliverRuntimePromise = null;
function resetSessionMaintenanceWarningForTests() {
    warnedContexts.clear();
    deliverRuntimePromise = null;
}
exports.__testing = {
    resetSessionMaintenanceWarningForTests,
};
function loadDeliverRuntime() {
    deliverRuntimePromise ?? (deliverRuntimePromise = Promise.resolve().then(() => __importStar(require("./outbound/deliver-runtime.js"))));
    return deliverRuntimePromise;
}
function shouldSendWarning() {
    return process.env.NODE_ENV !== "test";
}
function buildWarningContext(params) {
    const { warning } = params;
    return [
        warning.activeSessionKey,
        warning.pruneAfterMs,
        warning.maxEntries,
        warning.wouldPrune ? "prune" : "",
        warning.wouldCap ? "cap" : "",
    ]
        .filter(Boolean)
        .join("|");
}
function formatDuration(ms) {
    if (ms >= 86400000) {
        const days = Math.round(ms / 86400000);
        return `${days} day${days === 1 ? "" : "s"}`;
    }
    if (ms >= 3600000) {
        const hours = Math.round(ms / 3600000);
        return `${hours} hour${hours === 1 ? "" : "s"}`;
    }
    if (ms >= 60000) {
        const mins = Math.round(ms / 60000);
        return `${mins} minute${mins === 1 ? "" : "s"}`;
    }
    const secs = Math.round(ms / 1000);
    return `${secs} second${secs === 1 ? "" : "s"}`;
}
function buildWarningText(warning) {
    const reasons = [];
    if (warning.wouldPrune) {
        reasons.push(`older than ${formatDuration(warning.pruneAfterMs)}`);
    }
    if (warning.wouldCap) {
        reasons.push(`not in the most recent ${warning.maxEntries} sessions`);
    }
    const reasonText = reasons.length > 0 ? reasons.join(" and ") : "over maintenance limits";
    return (`⚠️ Session maintenance warning: this active session would be evicted (${reasonText}). ` +
        `Maintenance is set to warn-only, so nothing was reset. ` +
        `To enforce cleanup, set \`session.maintenance.mode: "enforce"\` or increase the limits.`);
}
function resolveWarningDeliveryTarget(entry) {
    const context = (0, delivery_context_shared_js_1.deliveryContextFromSession)(entry);
    const channel = context?.channel
        ? ((0, message_channel_js_1.normalizeMessageChannel)(context.channel) ?? context.channel)
        : undefined;
    return {
        channel: channel && (0, message_channel_js_1.isDeliverableMessageChannel)(channel) ? channel : undefined,
        to: context?.to,
        accountId: context?.accountId,
        threadId: context?.threadId,
    };
}
async function deliverSessionMaintenanceWarning(params) {
    if (!shouldSendWarning()) {
        return;
    }
    const contextKey = buildWarningContext(params);
    if (warnedContexts.get(params.sessionKey) === contextKey) {
        return;
    }
    warnedContexts.set(params.sessionKey, contextKey);
    const text = buildWarningText(params.warning);
    const target = resolveWarningDeliveryTarget(params.entry);
    if (!target.channel || !target.to) {
        (0, system_events_js_1.enqueueSystemEvent)(text, { sessionKey: params.sessionKey });
        return;
    }
    const channel = (0, message_channel_js_1.normalizeMessageChannel)(target.channel) ?? target.channel;
    if (!(0, message_channel_js_1.isDeliverableMessageChannel)(channel)) {
        (0, system_events_js_1.enqueueSystemEvent)(text, { sessionKey: params.sessionKey });
        return;
    }
    try {
        const { deliverOutboundPayloads } = await loadDeliverRuntime();
        const outboundSession = (0, session_context_js_1.buildOutboundSessionContext)({
            cfg: params.cfg,
            sessionKey: params.sessionKey,
        });
        await deliverOutboundPayloads({
            cfg: params.cfg,
            channel,
            to: target.to,
            accountId: target.accountId,
            threadId: target.threadId,
            payloads: [{ text }],
            session: outboundSession,
        });
    }
    catch (err) {
        log.warn(`Failed to deliver session maintenance warning: ${String(err)}`);
        (0, system_events_js_1.enqueueSystemEvent)(text, { sessionKey: params.sessionKey });
    }
}
