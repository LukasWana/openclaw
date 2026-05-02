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
exports.resolveDeliveryTarget = resolveDeliveryTarget;
const main_session_js_1 = require("../../config/sessions/main-session.js");
const paths_js_1 = require("../../config/sessions/paths.js");
const store_load_js_1 = require("../../config/sessions/store-load.js");
const errors_js_1 = require("../../infra/errors.js");
const target_id_resolution_js_1 = require("../../infra/outbound/target-id-resolution.js");
const targets_loaded_js_1 = require("../../infra/outbound/targets-loaded.js");
const targets_session_js_1 = require("../../infra/outbound/targets-session.js");
const session_key_js_1 = require("../../routing/session-key.js");
let targetsRuntimePromise;
async function loadTargetsRuntime() {
    targetsRuntimePromise ?? (targetsRuntimePromise = Promise.resolve().then(() => __importStar(require("../../infra/outbound/targets.runtime.js"))));
    return await targetsRuntimePromise;
}
async function resolveOutboundTargetWithRuntime(params) {
    const loaded = (0, targets_loaded_js_1.tryResolveLoadedOutboundTarget)(params);
    if (loaded) {
        return loaded;
    }
    const { resolveOutboundTarget } = await loadTargetsRuntime();
    return resolveOutboundTarget(params);
}
let channelSelectionRuntimePromise;
let deliveryTargetRuntimePromise;
async function loadChannelSelectionRuntime() {
    channelSelectionRuntimePromise ?? (channelSelectionRuntimePromise = Promise.resolve().then(() => __importStar(require("../../infra/outbound/channel-selection.runtime.js"))));
    return await channelSelectionRuntimePromise;
}
async function loadDeliveryTargetRuntime() {
    deliveryTargetRuntimePromise ?? (deliveryTargetRuntimePromise = Promise.resolve().then(() => __importStar(require("./delivery-target.runtime.js"))));
    return await deliveryTargetRuntimePromise;
}
async function resolveDeliveryTarget(cfg, agentId, jobPayload) {
    const requestedChannel = typeof jobPayload.channel === "string" ? jobPayload.channel : "last";
    const explicitTo = typeof jobPayload.to === "string" ? jobPayload.to : undefined;
    const allowMismatchedLastTo = requestedChannel === "last";
    const sessionCfg = cfg.session;
    const mainSessionKey = (0, main_session_js_1.resolveAgentMainSessionKey)({ cfg, agentId });
    const storePath = (0, paths_js_1.resolveStorePath)(sessionCfg?.store, { agentId });
    const store = (0, store_load_js_1.loadSessionStore)(storePath);
    // Look up thread-specific session first (e.g. agent:main:main:thread:1234),
    // then fall back to the main session entry.
    const threadSessionKey = jobPayload.sessionKey?.trim();
    const threadEntry = threadSessionKey ? store[threadSessionKey] : undefined;
    const main = threadEntry ?? store[mainSessionKey];
    const preliminary = (0, targets_session_js_1.resolveSessionDeliveryTarget)({
        entry: main,
        requestedChannel,
        explicitTo,
        explicitThreadId: jobPayload.threadId,
        allowMismatchedLastTo,
    });
    let fallbackChannel;
    let channelResolutionError;
    if (!preliminary.channel) {
        if (preliminary.lastChannel) {
            fallbackChannel = preliminary.lastChannel;
        }
        else {
            try {
                const { resolveMessageChannelSelection } = await loadChannelSelectionRuntime();
                const selection = await resolveMessageChannelSelection({ cfg });
                fallbackChannel = selection.channel;
            }
            catch (err) {
                const detail = (0, errors_js_1.formatErrorMessage)(err);
                channelResolutionError = new Error(`${detail} Set delivery.channel explicitly or use a main session with a previous channel.`);
            }
        }
    }
    const resolved = fallbackChannel
        ? (0, targets_session_js_1.resolveSessionDeliveryTarget)({
            entry: main,
            requestedChannel,
            explicitTo,
            explicitThreadId: jobPayload.threadId,
            fallbackChannel,
            allowMismatchedLastTo,
            mode: preliminary.mode,
        })
        : preliminary;
    const channel = resolved.channel ?? fallbackChannel;
    const mode = resolved.mode;
    let toCandidate = resolved.to;
    // Prefer an explicit accountId from the job's delivery config (set via
    // --account on cron add/edit). Fall back to the session's lastAccountId,
    // then to the agent's bound account from bindings config.
    const explicitAccountId = typeof jobPayload.accountId === "string" && jobPayload.accountId.trim()
        ? jobPayload.accountId.trim()
        : undefined;
    let accountId = explicitAccountId ?? resolved.accountId;
    if (!accountId && channel) {
        const { resolveFirstBoundAccountId } = await loadDeliveryTargetRuntime();
        accountId = resolveFirstBoundAccountId({ cfg, channelId: channel, agentId });
    }
    // job.delivery.accountId takes highest precedence — explicitly set by the job author.
    if (jobPayload.accountId) {
        accountId = jobPayload.accountId;
    }
    // Carry threadId when it was explicitly set (from :topic: parsing or config)
    // or when delivering to the same recipient as the session's last conversation.
    // Session-derived threadIds are dropped when the target differs to prevent
    // stale thread IDs from leaking to a different chat.
    const threadId = resolved.threadId &&
        (resolved.threadIdExplicit || (resolved.to && resolved.to === resolved.lastTo))
        ? resolved.threadId
        : undefined;
    if (!channel) {
        return {
            ok: false,
            channel: undefined,
            to: undefined,
            accountId,
            threadId,
            mode,
            error: channelResolutionError ??
                new Error("Channel is required when delivery.channel=last has no previous channel."),
        };
    }
    let effectiveAllowFrom;
    if (mode === "implicit") {
        const { getLoadedChannelPluginForRead, mapAllowFromEntries, readChannelAllowFromStoreEntriesSync, } = await loadDeliveryTargetRuntime();
        const channelPlugin = getLoadedChannelPluginForRead(channel);
        const resolvedAccountId = (0, session_key_js_1.normalizeAccountId)(accountId);
        const configuredAllowFromRaw = channelPlugin?.config.resolveAllowFrom?.({
            cfg,
            accountId: resolvedAccountId,
        });
        const configuredAllowFrom = configuredAllowFromRaw
            ? mapAllowFromEntries(configuredAllowFromRaw)
            : [];
        const storeAllowFrom = readChannelAllowFromStoreEntriesSync(channel, process.env, resolvedAccountId);
        const allowFromOverride = [...new Set([...configuredAllowFrom, ...storeAllowFrom])];
        effectiveAllowFrom = allowFromOverride;
        if (toCandidate && allowFromOverride.length > 0) {
            const currentTargetResolution = await resolveOutboundTargetWithRuntime({
                channel,
                to: toCandidate,
                cfg,
                accountId,
                mode,
                allowFrom: effectiveAllowFrom,
            });
            if (!currentTargetResolution.ok) {
                toCandidate = allowFromOverride[0];
            }
        }
    }
    const docked = await resolveOutboundTargetWithRuntime({
        channel,
        to: toCandidate,
        cfg,
        accountId,
        mode,
        allowFrom: effectiveAllowFrom,
    });
    if (!docked.ok) {
        return {
            ok: false,
            channel,
            to: undefined,
            accountId,
            threadId,
            mode,
            error: docked.error,
        };
    }
    const idLikeTarget = await (0, target_id_resolution_js_1.maybeResolveIdLikeTarget)({
        cfg,
        channel,
        input: docked.to,
        accountId,
    });
    return {
        ok: true,
        channel,
        to: idLikeTarget?.to ?? docked.to,
        accountId,
        threadId,
        mode,
    };
}
