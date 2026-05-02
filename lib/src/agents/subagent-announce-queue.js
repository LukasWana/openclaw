"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetAnnounceQueuesForTests = resetAnnounceQueuesForTests;
exports.enqueueAnnounce = enqueueAnnounce;
const runtime_js_1 = require("../runtime.js");
const delivery_context_js_1 = require("../utils/delivery-context.js");
const queue_helpers_js_1 = require("../utils/queue-helpers.js");
const ANNOUNCE_QUEUES = new Map();
function resetAnnounceQueuesForTests() {
    // Test isolation: other suites may leave a draining queue behind in the worker.
    // Clearing the map alone isn't enough because drain loops capture `queue` by reference.
    for (const queue of ANNOUNCE_QUEUES.values()) {
        queue.items.length = 0;
        queue.summaryLines.length = 0;
        queue.droppedCount = 0;
        queue.lastEnqueuedAt = 0;
    }
    ANNOUNCE_QUEUES.clear();
}
function getAnnounceQueue(key, settings, send) {
    const existing = ANNOUNCE_QUEUES.get(key);
    if (existing) {
        (0, queue_helpers_js_1.applyQueueRuntimeSettings)({
            target: existing,
            settings,
        });
        existing.send = send;
        return existing;
    }
    const created = {
        items: [],
        draining: false,
        lastEnqueuedAt: 0,
        mode: settings.mode,
        debounceMs: typeof settings.debounceMs === "number" ? Math.max(0, settings.debounceMs) : 1000,
        cap: typeof settings.cap === "number" && settings.cap > 0 ? Math.floor(settings.cap) : 20,
        dropPolicy: settings.dropPolicy ?? "summarize",
        droppedCount: 0,
        summaryLines: [],
        send,
        consecutiveFailures: 0,
    };
    (0, queue_helpers_js_1.applyQueueRuntimeSettings)({
        target: created,
        settings,
    });
    ANNOUNCE_QUEUES.set(key, created);
    return created;
}
function hasAnnounceCrossChannelItems(items) {
    return (0, queue_helpers_js_1.hasCrossChannelItems)(items, (item) => {
        if (!item.origin) {
            return {};
        }
        if (!item.originKey) {
            return { cross: true };
        }
        return { key: item.originKey };
    });
}
function scheduleAnnounceDrain(key) {
    const queue = (0, queue_helpers_js_1.beginQueueDrain)(ANNOUNCE_QUEUES, key);
    if (!queue) {
        return;
    }
    void (async () => {
        try {
            const collectState = { forceIndividualCollect: false };
            for (;;) {
                if (queue.items.length === 0 && queue.droppedCount === 0) {
                    break;
                }
                await (0, queue_helpers_js_1.waitForQueueDebounce)(queue);
                if (queue.mode === "collect") {
                    const collectDrainResult = await (0, queue_helpers_js_1.drainCollectQueueStep)({
                        collectState,
                        isCrossChannel: hasAnnounceCrossChannelItems(queue.items),
                        items: queue.items,
                        run: async (item) => await queue.send(item),
                    });
                    if (collectDrainResult === "empty") {
                        break;
                    }
                    if (collectDrainResult === "drained") {
                        continue;
                    }
                    const items = queue.items.slice();
                    const summary = (0, queue_helpers_js_1.previewQueueSummaryPrompt)({ state: queue, noun: "announce" });
                    const prompt = (0, queue_helpers_js_1.buildCollectPrompt)({
                        title: "[Queued announce messages while agent was busy]",
                        items,
                        summary,
                        renderItem: (item, idx) => `---\nQueued #${idx + 1}\n${item.prompt}`.trim(),
                    });
                    const internalEvents = items.flatMap((item) => item.internalEvents ?? []);
                    const last = items.at(-1);
                    if (!last) {
                        break;
                    }
                    await queue.send({
                        ...last,
                        prompt,
                        internalEvents: internalEvents.length > 0 ? internalEvents : last.internalEvents,
                    });
                    queue.items.splice(0, items.length);
                    if (summary) {
                        (0, queue_helpers_js_1.clearQueueSummaryState)(queue);
                    }
                    continue;
                }
                const summaryPrompt = (0, queue_helpers_js_1.previewQueueSummaryPrompt)({ state: queue, noun: "announce" });
                if (summaryPrompt) {
                    if (!(await (0, queue_helpers_js_1.drainNextQueueItem)(queue.items, async (item) => await queue.send({ ...item, prompt: summaryPrompt })))) {
                        break;
                    }
                    (0, queue_helpers_js_1.clearQueueSummaryState)(queue);
                    continue;
                }
                if (!(await (0, queue_helpers_js_1.drainNextQueueItem)(queue.items, async (item) => await queue.send(item)))) {
                    break;
                }
            }
            // Drain succeeded — reset failure counter.
            queue.consecutiveFailures = 0;
        }
        catch (err) {
            queue.consecutiveFailures++;
            // Exponential backoff on consecutive failures: 2s, 4s, 8s, ... capped at 60s.
            const errorBackoffMs = Math.min(1000 * Math.pow(2, queue.consecutiveFailures), 60000);
            const retryDelayMs = Math.max(errorBackoffMs, queue.debounceMs);
            queue.lastEnqueuedAt = Date.now() + retryDelayMs - queue.debounceMs;
            runtime_js_1.defaultRuntime.error?.(`announce queue drain failed for ${key} (attempt ${queue.consecutiveFailures}, retry in ${Math.round(retryDelayMs / 1000)}s): ${String(err)}`);
        }
        finally {
            queue.draining = false;
            if (queue.items.length === 0 && queue.droppedCount === 0) {
                ANNOUNCE_QUEUES.delete(key);
            }
            else {
                scheduleAnnounceDrain(key);
            }
        }
    })();
}
function enqueueAnnounce(params) {
    const queue = getAnnounceQueue(params.key, params.settings, params.send);
    // Preserve any retry backoff marker already encoded in lastEnqueuedAt.
    queue.lastEnqueuedAt = Math.max(queue.lastEnqueuedAt, Date.now());
    const shouldEnqueue = (0, queue_helpers_js_1.applyQueueDropPolicy)({
        queue,
        summarize: (item) => item.summaryLine?.trim() || item.prompt.trim(),
    });
    if (!shouldEnqueue) {
        if (queue.dropPolicy === "new") {
            scheduleAnnounceDrain(params.key);
        }
        return false;
    }
    const origin = (0, delivery_context_js_1.normalizeDeliveryContext)(params.item.origin);
    const originKey = (0, delivery_context_js_1.deliveryContextKey)(origin);
    queue.items.push({ ...params.item, origin, originKey });
    scheduleAnnounceDrain(params.key);
    return true;
}
