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
exports.buildReplyPayloads = buildReplyPayloads;
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const globals_js_1 = require("../../globals.js");
const heartbeat_js_1 = require("../heartbeat.js");
const tokens_js_1 = require("../tokens.js");
const agent_runner_utils_js_1 = require("./agent-runner-utils.js");
const block_reply_pipeline_js_1 = require("./block-reply-pipeline.js");
const origin_routing_js_1 = require("./origin-routing.js");
const reply_delivery_js_1 = require("./reply-delivery.js");
const reply_payloads_base_js_1 = require("./reply-payloads-base.js");
let replyPayloadsDedupeRuntimePromise = null;
function loadReplyPayloadsDedupeRuntime() {
    replyPayloadsDedupeRuntimePromise ?? (replyPayloadsDedupeRuntimePromise = Promise.resolve().then(() => __importStar(require("./reply-payloads-dedupe.runtime.js"))));
    return replyPayloadsDedupeRuntimePromise;
}
async function normalizeReplyPayloadMedia(params) {
    if (!params.normalizeMediaPaths || !(0, reply_payload_1.resolveSendableOutboundReplyParts)(params.payload).hasMedia) {
        return params.payload;
    }
    try {
        return await params.normalizeMediaPaths(params.payload);
    }
    catch (err) {
        (0, globals_js_1.logVerbose)(`reply payload media normalization failed: ${String(err)}`);
        return {
            ...params.payload,
            mediaUrl: undefined,
            mediaUrls: undefined,
            audioAsVoice: false,
        };
    }
}
async function normalizeSentMediaUrlsForDedupe(params) {
    if (params.sentMediaUrls.length === 0 || !params.normalizeMediaPaths) {
        return params.sentMediaUrls;
    }
    const normalizedUrls = [];
    const seen = new Set();
    for (const raw of params.sentMediaUrls) {
        const trimmed = raw.trim();
        if (!trimmed) {
            continue;
        }
        if (!seen.has(trimmed)) {
            seen.add(trimmed);
            normalizedUrls.push(trimmed);
        }
        try {
            const normalized = await params.normalizeMediaPaths({
                mediaUrl: trimmed,
                mediaUrls: [trimmed],
            });
            const normalizedMediaUrls = (0, reply_payload_1.resolveSendableOutboundReplyParts)(normalized).mediaUrls;
            for (const mediaUrl of normalizedMediaUrls) {
                const candidate = mediaUrl.trim();
                if (!candidate || seen.has(candidate)) {
                    continue;
                }
                seen.add(candidate);
                normalizedUrls.push(candidate);
            }
        }
        catch (err) {
            (0, globals_js_1.logVerbose)(`messaging tool sent-media normalization failed: ${String(err)}`);
        }
    }
    return normalizedUrls;
}
async function buildReplyPayloads(params) {
    let didLogHeartbeatStrip = params.didLogHeartbeatStrip;
    const sanitizedPayloads = params.isHeartbeat
        ? params.payloads
        : params.payloads.flatMap((payload) => {
            let text = payload.text;
            if (payload.isError && text && (0, agent_runner_utils_js_1.isBunFetchSocketError)(text)) {
                text = (0, agent_runner_utils_js_1.formatBunFetchSocketError)(text);
            }
            if (!text || !text.includes("HEARTBEAT_OK")) {
                return [{ ...payload, text }];
            }
            const stripped = (0, heartbeat_js_1.stripHeartbeatToken)(text, { mode: "message" });
            if (stripped.didStrip && !didLogHeartbeatStrip) {
                didLogHeartbeatStrip = true;
                (0, globals_js_1.logVerbose)("Stripped stray HEARTBEAT_OK token from reply");
            }
            const hasMedia = (0, reply_payload_1.resolveSendableOutboundReplyParts)(payload).hasMedia;
            if (stripped.shouldSkip && !hasMedia) {
                return [];
            }
            return [{ ...payload, text: stripped.text }];
        });
    const replyTaggedPayloads = (await Promise.all((0, reply_payloads_base_js_1.applyReplyThreading)({
        payloads: sanitizedPayloads,
        replyToMode: params.replyToMode,
        replyToChannel: params.replyToChannel,
        currentMessageId: params.currentMessageId,
        replyThreading: params.replyThreading,
    }).map(async (payload) => {
        const parsed = (0, reply_delivery_js_1.normalizeReplyPayloadDirectives)({
            payload,
            currentMessageId: params.currentMessageId,
            silentToken: tokens_js_1.SILENT_REPLY_TOKEN,
            parseMode: "always",
        }).payload;
        return await normalizeReplyPayloadMedia({
            payload: parsed,
            normalizeMediaPaths: params.normalizeMediaPaths,
        });
    }))).filter(reply_payloads_base_js_1.isRenderablePayload);
    const silentFilteredPayloads = params.silentExpected ? [] : replyTaggedPayloads;
    // Drop final payloads only when block streaming succeeded end-to-end.
    // If streaming aborted (e.g., timeout), fall back to final payloads.
    const shouldDropFinalPayloads = params.blockStreamingEnabled &&
        Boolean(params.blockReplyPipeline?.didStream()) &&
        !params.blockReplyPipeline?.isAborted();
    const messagingToolSentTexts = params.messagingToolSentTexts ?? [];
    const messagingToolSentTargets = params.messagingToolSentTargets ?? [];
    const shouldCheckMessagingToolDedupe = messagingToolSentTexts.length > 0 ||
        (params.messagingToolSentMediaUrls?.length ?? 0) > 0 ||
        messagingToolSentTargets.length > 0;
    const dedupeRuntime = shouldCheckMessagingToolDedupe
        ? await loadReplyPayloadsDedupeRuntime()
        : null;
    const suppressMessagingToolReplies = dedupeRuntime?.shouldSuppressMessagingToolReplies({
        messageProvider: (0, origin_routing_js_1.resolveOriginMessageProvider)({
            originatingChannel: params.originatingChannel,
            provider: params.messageProvider,
        }),
        messagingToolSentTargets,
        originatingTo: (0, origin_routing_js_1.resolveOriginMessageTo)({
            originatingTo: params.originatingTo,
        }),
        accountId: (0, origin_routing_js_1.resolveOriginAccountId)({
            originatingAccountId: params.accountId,
        }),
    }) ?? false;
    // Only dedupe against messaging tool sends for the same origin target.
    // Cross-target sends (for example posting to another channel) must not
    // suppress the current conversation's final reply.
    // If target metadata is unavailable, keep legacy dedupe behavior.
    const dedupeMessagingToolPayloads = suppressMessagingToolReplies || messagingToolSentTargets.length === 0;
    const messagingToolSentMediaUrls = dedupeMessagingToolPayloads
        ? await normalizeSentMediaUrlsForDedupe({
            sentMediaUrls: params.messagingToolSentMediaUrls ?? [],
            normalizeMediaPaths: params.normalizeMediaPaths,
        })
        : (params.messagingToolSentMediaUrls ?? []);
    const dedupedPayloads = dedupeMessagingToolPayloads
        ? (dedupeRuntime ?? (await loadReplyPayloadsDedupeRuntime())).filterMessagingToolDuplicates({
            payloads: silentFilteredPayloads,
            sentTexts: messagingToolSentTexts,
        })
        : silentFilteredPayloads;
    const mediaFilteredPayloads = dedupeMessagingToolPayloads
        ? (dedupeRuntime ?? (await loadReplyPayloadsDedupeRuntime())).filterMessagingToolMediaDuplicates({
            payloads: dedupedPayloads,
            sentMediaUrls: messagingToolSentMediaUrls,
        })
        : dedupedPayloads;
    // Filter out payloads already sent via pipeline or directly during tool flush.
    const filteredPayloads = shouldDropFinalPayloads
        ? mediaFilteredPayloads.filter((payload) => payload.isError)
        : params.blockStreamingEnabled
            ? mediaFilteredPayloads.filter((payload) => !params.blockReplyPipeline?.hasSentPayload(payload))
            : params.directlySentBlockKeys?.size
                ? mediaFilteredPayloads.filter((payload) => !params.directlySentBlockKeys.has((0, block_reply_pipeline_js_1.createBlockReplyContentKey)(payload)))
                : mediaFilteredPayloads;
    const replyPayloads = suppressMessagingToolReplies ? [] : filteredPayloads;
    return {
        replyPayloads,
        didLogHeartbeatStrip,
    };
}
