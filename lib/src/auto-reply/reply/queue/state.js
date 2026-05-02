"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FOLLOWUP_QUEUES = exports.DEFAULT_QUEUE_DROP = exports.DEFAULT_QUEUE_CAP = exports.DEFAULT_QUEUE_DEBOUNCE_MS = void 0;
exports.getExistingFollowupQueue = getExistingFollowupQueue;
exports.getFollowupQueue = getFollowupQueue;
exports.clearFollowupQueue = clearFollowupQueue;
exports.refreshQueuedFollowupSession = refreshQueuedFollowupSession;
const global_singleton_js_1 = require("../../../shared/global-singleton.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const queue_helpers_js_1 = require("../../../utils/queue-helpers.js");
exports.DEFAULT_QUEUE_DEBOUNCE_MS = 1000;
exports.DEFAULT_QUEUE_CAP = 20;
exports.DEFAULT_QUEUE_DROP = "summarize";
/**
 * Share followup queues across bundled chunks so busy-session enqueue/drain
 * logic observes one queue registry per process.
 */
const FOLLOWUP_QUEUES_KEY = Symbol.for("openclaw.followupQueues");
exports.FOLLOWUP_QUEUES = (0, global_singleton_js_1.resolveGlobalMap)(FOLLOWUP_QUEUES_KEY);
function getExistingFollowupQueue(key) {
    const cleaned = key.trim();
    if (!cleaned) {
        return undefined;
    }
    return exports.FOLLOWUP_QUEUES.get(cleaned);
}
function getFollowupQueue(key, settings) {
    const existing = exports.FOLLOWUP_QUEUES.get(key);
    if (existing) {
        (0, queue_helpers_js_1.applyQueueRuntimeSettings)({
            target: existing,
            settings,
        });
        return existing;
    }
    const created = {
        items: [],
        draining: false,
        lastEnqueuedAt: 0,
        mode: settings.mode,
        debounceMs: typeof settings.debounceMs === "number"
            ? Math.max(0, settings.debounceMs)
            : exports.DEFAULT_QUEUE_DEBOUNCE_MS,
        cap: typeof settings.cap === "number" && settings.cap > 0
            ? Math.floor(settings.cap)
            : exports.DEFAULT_QUEUE_CAP,
        dropPolicy: settings.dropPolicy ?? exports.DEFAULT_QUEUE_DROP,
        droppedCount: 0,
        summaryLines: [],
    };
    (0, queue_helpers_js_1.applyQueueRuntimeSettings)({
        target: created,
        settings,
    });
    exports.FOLLOWUP_QUEUES.set(key, created);
    return created;
}
function clearFollowupQueue(key) {
    const cleaned = key.trim();
    const queue = getExistingFollowupQueue(cleaned);
    if (!queue) {
        return 0;
    }
    const cleared = queue.items.length + queue.droppedCount;
    queue.items.length = 0;
    queue.droppedCount = 0;
    queue.summaryLines = [];
    queue.lastRun = undefined;
    queue.lastEnqueuedAt = 0;
    exports.FOLLOWUP_QUEUES.delete(cleaned);
    return cleared;
}
function refreshQueuedFollowupSession(params) {
    const cleaned = params.key.trim();
    if (!cleaned) {
        return;
    }
    const queue = getExistingFollowupQueue(cleaned);
    if (!queue) {
        return;
    }
    const shouldRewriteSession = Boolean(params.previousSessionId) &&
        Boolean(params.nextSessionId) &&
        params.previousSessionId !== params.nextSessionId;
    const shouldRewriteSelection = typeof params.nextProvider === "string" ||
        typeof params.nextModel === "string" ||
        Object.hasOwn(params, "nextAuthProfileId") ||
        Object.hasOwn(params, "nextAuthProfileIdSource");
    if (!shouldRewriteSession && !shouldRewriteSelection) {
        return;
    }
    const rewriteRun = (run) => {
        if (!run) {
            return;
        }
        if (shouldRewriteSession && run.sessionId === params.previousSessionId) {
            run.sessionId = params.nextSessionId;
            const nextSessionFile = (0, string_coerce_js_1.normalizeOptionalString)(params.nextSessionFile);
            if (nextSessionFile) {
                run.sessionFile = nextSessionFile;
            }
        }
        if (shouldRewriteSelection) {
            if (typeof params.nextProvider === "string") {
                run.provider = params.nextProvider;
            }
            if (typeof params.nextModel === "string") {
                run.model = params.nextModel;
            }
            if (Object.hasOwn(params, "nextAuthProfileId")) {
                run.authProfileId = (0, string_coerce_js_1.normalizeOptionalString)(params.nextAuthProfileId);
            }
            if (Object.hasOwn(params, "nextAuthProfileIdSource")) {
                run.authProfileIdSource = run.authProfileId ? params.nextAuthProfileIdSource : undefined;
            }
        }
    };
    rewriteRun(queue.lastRun);
    for (const item of queue.items) {
        rewriteRun(item.run);
    }
}
