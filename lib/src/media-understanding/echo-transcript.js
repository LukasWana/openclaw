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
exports.DEFAULT_ECHO_TRANSCRIPT_FORMAT = void 0;
exports.sendTranscriptEcho = sendTranscriptEcho;
const globals_js_1 = require("../globals.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
let deliverRuntimePromise = null;
function loadDeliverRuntime() {
    deliverRuntimePromise ?? (deliverRuntimePromise = Promise.resolve().then(() => __importStar(require("../infra/outbound/deliver-runtime.js"))));
    return deliverRuntimePromise;
}
exports.DEFAULT_ECHO_TRANSCRIPT_FORMAT = '📝 "{transcript}"';
function formatEchoTranscript(transcript, format) {
    return format.replace("{transcript}", transcript);
}
/**
 * Sends the transcript echo back to the originating chat.
 * Best-effort: logs on failure, never throws.
 */
async function sendTranscriptEcho(params) {
    const { ctx, cfg, transcript } = params;
    const channel = ctx.Provider ?? ctx.Surface ?? "";
    const to = ctx.OriginatingTo ?? ctx.From ?? "";
    if (!channel || !to) {
        if ((0, globals_js_1.shouldLogVerbose)()) {
            (0, globals_js_1.logVerbose)("media: echo-transcript skipped (no channel/to resolved from ctx)");
        }
        return;
    }
    const normalizedChannel = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(channel);
    if (!(0, message_channel_js_1.isDeliverableMessageChannel)(normalizedChannel)) {
        if ((0, globals_js_1.shouldLogVerbose)()) {
            (0, globals_js_1.logVerbose)(`media: echo-transcript skipped (channel "${normalizedChannel}" is not deliverable)`);
        }
        return;
    }
    const text = formatEchoTranscript(transcript, params.format ?? exports.DEFAULT_ECHO_TRANSCRIPT_FORMAT);
    try {
        const { deliverOutboundPayloads } = await loadDeliverRuntime();
        await deliverOutboundPayloads({
            cfg,
            channel: normalizedChannel,
            to,
            accountId: ctx.AccountId ?? undefined,
            threadId: ctx.MessageThreadId ?? undefined,
            payloads: [{ text }],
            bestEffort: true,
        });
        if ((0, globals_js_1.shouldLogVerbose)()) {
            (0, globals_js_1.logVerbose)(`media: echo-transcript sent to ${normalizedChannel}/${to}`);
        }
    }
    catch (err) {
        (0, globals_js_1.logVerbose)(`media: echo-transcript delivery failed: ${String(err)}`);
    }
}
