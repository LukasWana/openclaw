"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.enqueueFollowupRun = enqueueFollowupRun;
exports.getFollowupQueueDepth = getFollowupQueueDepth;
exports.resetRecentQueuedMessageIdDedupe = resetRecentQueuedMessageIdDedupe;
const dedupe_js_1 = require("../../../infra/dedupe.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const queue_helpers_js_1 = require("../../../utils/queue-helpers.js");
const drain_js_1 = require("./drain.js");
const state_js_1 = require("./state.js");
/**
 * Keep queued message-id dedupe shared across bundled chunks so redeliveries
 * are rejected no matter which chunk receives the enqueue call.
 */
const RECENT_QUEUE_MESSAGE_IDS_KEY = Symbol.for("openclaw.recentQueueMessageIds");
const RECENT_QUEUE_MESSAGE_IDS = (0, dedupe_js_1.resolveGlobalDedupeCache)(RECENT_QUEUE_MESSAGE_IDS_KEY, {
    ttlMs: 5 * 60 * 1000,
    maxSize: 10000,
});
function buildRecentMessageIdKey(run, queueKey) {
    const messageId = (0, string_coerce_js_1.normalizeOptionalString)(run.messageId);
    if (!messageId) {
        return undefined;
    }
    // Use JSON tuple serialization to avoid delimiter-collision edge cases when
    // channel/to/account values contain "|" characters.
    return JSON.stringify([
        "queue",
        queueKey,
        run.originatingChannel ?? "",
        run.originatingTo ?? "",
        run.originatingAccountId ?? "",
        run.originatingThreadId == null ? "" : String(run.originatingThreadId),
        messageId,
    ]);
}
function isRunAlreadyQueued(run, items, allowPromptFallback = false) {
    const hasSameRouting = (item) => item.originatingChannel === run.originatingChannel &&
        item.originatingTo === run.originatingTo &&
        item.originatingAccountId === run.originatingAccountId &&
        item.originatingThreadId === run.originatingThreadId;
    const messageId = (0, string_coerce_js_1.normalizeOptionalString)(run.messageId);
    if (messageId) {
        return items.some((item) => (0, string_coerce_js_1.normalizeOptionalString)(item.messageId) === messageId && hasSameRouting(item));
    }
    if (!allowPromptFallback) {
        return false;
    }
    return items.some((item) => item.prompt === run.prompt && hasSameRouting(item));
}
function enqueueFollowupRun(key, run, settings, dedupeMode = "message-id", runFollowup, restartIfIdle = true) {
    const queue = (0, state_js_1.getFollowupQueue)(key, settings);
    const recentMessageIdKey = dedupeMode !== "none" ? buildRecentMessageIdKey(run, key) : undefined;
    if (recentMessageIdKey && RECENT_QUEUE_MESSAGE_IDS.peek(recentMessageIdKey)) {
        return false;
    }
    const dedupe = dedupeMode === "none"
        ? undefined
        : (item, items) => isRunAlreadyQueued(item, items, dedupeMode === "prompt");
    // Deduplicate: skip if the same message is already queued.
    if ((0, queue_helpers_js_1.shouldSkipQueueItem)({ item: run, items: queue.items, dedupe })) {
        return false;
    }
    queue.lastEnqueuedAt = Date.now();
    queue.lastRun = run.run;
    const shouldEnqueue = (0, queue_helpers_js_1.applyQueueDropPolicy)({
        queue,
        summarize: (item) => (0, string_coerce_js_1.normalizeOptionalString)(item.summaryLine) || item.prompt.trim(),
    });
    if (!shouldEnqueue) {
        return false;
    }
    queue.items.push(run);
    if (recentMessageIdKey) {
        RECENT_QUEUE_MESSAGE_IDS.check(recentMessageIdKey);
    }
    if (runFollowup) {
        (0, drain_js_1.rememberFollowupDrainCallback)(key, runFollowup);
    }
    // If drain finished and deleted the queue before this item arrived, a new queue
    // object was created (draining: false) but nobody scheduled a drain for it.
    // Use the cached callback to restart the drain now.
    if (restartIfIdle && !queue.draining) {
        (0, drain_js_1.kickFollowupDrainIfIdle)(key);
    }
    return true;
}
function getFollowupQueueDepth(key) {
    const queue = (0, state_js_1.getExistingFollowupQueue)(key);
    if (!queue) {
        return 0;
    }
    return queue.items.length;
}
function resetRecentQueuedMessageIdDedupe() {
    RECENT_QUEUE_MESSAGE_IDS.clear();
}
