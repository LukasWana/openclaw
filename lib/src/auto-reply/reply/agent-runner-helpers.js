"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.signalTypingIfNeeded = exports.finalizeWithFollowup = exports.createShouldEmitToolOutput = exports.createShouldEmitToolResult = exports.isAudioPayload = void 0;
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const sessions_js_1 = require("../../config/sessions.js");
const mime_js_1 = require("../../media/mime.js");
const thinking_js_1 = require("../thinking.js");
const queue_js_1 = require("./queue.js");
const hasAudioMedia = (urls) => Boolean(urls?.some((url) => (0, mime_js_1.isAudioFileName)(url)));
const isAudioPayload = (payload) => hasAudioMedia((0, reply_payload_1.resolveSendableOutboundReplyParts)(payload).mediaUrls);
exports.isAudioPayload = isAudioPayload;
function resolveCurrentVerboseLevel(params) {
    if (!params.sessionKey || !params.storePath) {
        return undefined;
    }
    try {
        const store = (0, sessions_js_1.loadSessionStore)(params.storePath);
        const entry = store[params.sessionKey];
        return typeof entry?.verboseLevel === "string"
            ? (0, thinking_js_1.normalizeVerboseLevel)(entry.verboseLevel)
            : undefined;
    }
    catch {
        // ignore store read failures
        return undefined;
    }
}
function createVerboseGate(params, shouldEmit) {
    // Normalize verbose values from session store/config so false/"false" still means off.
    const fallbackVerbose = params.resolvedVerboseLevel;
    return () => {
        return shouldEmit(resolveCurrentVerboseLevel(params) ?? fallbackVerbose);
    };
}
const createShouldEmitToolResult = (params) => {
    return createVerboseGate(params, (level) => level !== "off");
};
exports.createShouldEmitToolResult = createShouldEmitToolResult;
const createShouldEmitToolOutput = (params) => {
    return createVerboseGate(params, (level) => level === "full");
};
exports.createShouldEmitToolOutput = createShouldEmitToolOutput;
const finalizeWithFollowup = (value, queueKey, runFollowupTurn) => {
    (0, queue_js_1.scheduleFollowupDrain)(queueKey, runFollowupTurn);
    return value;
};
exports.finalizeWithFollowup = finalizeWithFollowup;
const signalTypingIfNeeded = async (payloads, typingSignals) => {
    const shouldSignalTyping = payloads.some((payload) => (0, reply_payload_1.hasOutboundReplyContent)(payload, { trimText: true }));
    if (shouldSignalTyping) {
        await typingSignals.signalRunStart();
    }
};
exports.signalTypingIfNeeded = signalTypingIfNeeded;
