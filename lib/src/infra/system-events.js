"use strict";
// Lightweight in-memory queue for human-readable system events that should be
// prefixed to the next prompt. We intentionally avoid persistence to keep
// events ephemeral. Events are session-scoped and require an explicit key.
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSystemEventContextChanged = isSystemEventContextChanged;
exports.enqueueSystemEvent = enqueueSystemEvent;
exports.drainSystemEventEntries = drainSystemEventEntries;
exports.consumeSystemEventEntries = consumeSystemEventEntries;
exports.drainSystemEvents = drainSystemEvents;
exports.peekSystemEventEntries = peekSystemEventEntries;
exports.peekSystemEvents = peekSystemEvents;
exports.hasSystemEvents = hasSystemEvents;
exports.resolveSystemEventDeliveryContext = resolveSystemEventDeliveryContext;
exports.resetSystemEventsForTest = resetSystemEventsForTest;
const global_singleton_js_1 = require("../shared/global-singleton.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const delivery_context_shared_js_1 = require("../utils/delivery-context.shared.js");
const MAX_EVENTS = 20;
const SYSTEM_EVENT_QUEUES_KEY = Symbol.for("openclaw.systemEvents.queues");
const queues = (0, global_singleton_js_1.resolveGlobalMap)(SYSTEM_EVENT_QUEUES_KEY);
function requireSessionKey(key) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(key) ?? "";
    if (!trimmed) {
        throw new Error("system events require a sessionKey");
    }
    return trimmed;
}
function normalizeContextKey(key) {
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(key) ?? null;
}
function getSessionQueue(sessionKey) {
    return queues.get(requireSessionKey(sessionKey));
}
function getOrCreateSessionQueue(sessionKey) {
    const key = requireSessionKey(sessionKey);
    const existing = queues.get(key);
    if (existing) {
        return existing;
    }
    const created = {
        queue: [],
        lastText: null,
        lastContextKey: null,
    };
    queues.set(key, created);
    return created;
}
function cloneSystemEvent(event) {
    return {
        ...event,
        ...(event.deliveryContext ? { deliveryContext: { ...event.deliveryContext } } : {}),
    };
}
function isSystemEventContextChanged(sessionKey, contextKey) {
    const existing = getSessionQueue(sessionKey);
    const normalized = normalizeContextKey(contextKey);
    return normalized !== (existing?.lastContextKey ?? null);
}
function enqueueSystemEvent(text, options) {
    const key = requireSessionKey(options?.sessionKey);
    const entry = getOrCreateSessionQueue(key);
    const cleaned = text.trim();
    if (!cleaned) {
        return false;
    }
    const normalizedContextKey = normalizeContextKey(options?.contextKey);
    const normalizedDeliveryContext = (0, delivery_context_shared_js_1.normalizeDeliveryContext)(options?.deliveryContext);
    entry.lastContextKey = normalizedContextKey;
    if (entry.lastText === cleaned) {
        return false;
    } // skip consecutive duplicates
    entry.lastText = cleaned;
    entry.queue.push({
        text: cleaned,
        ts: Date.now(),
        contextKey: normalizedContextKey,
        deliveryContext: normalizedDeliveryContext,
        trusted: options.trusted !== false,
    });
    if (entry.queue.length > MAX_EVENTS) {
        entry.queue.shift();
    }
    return true;
}
function drainSystemEventEntries(sessionKey) {
    const key = requireSessionKey(sessionKey);
    const entry = getSessionQueue(key);
    if (!entry || entry.queue.length === 0) {
        return [];
    }
    const out = entry.queue.map(cloneSystemEvent);
    entry.queue.length = 0;
    entry.lastText = null;
    entry.lastContextKey = null;
    queues.delete(key);
    return out;
}
function areDeliveryContextsEqual(left, right) {
    if (!left && !right) {
        return true;
    }
    if (!left || !right) {
        return false;
    }
    return ((left.channel ?? undefined) === (right.channel ?? undefined) &&
        (left.to ?? undefined) === (right.to ?? undefined) &&
        (left.threadId ?? undefined) === (right.threadId ?? undefined));
}
function areSystemEventsEqual(left, right) {
    return (left.text === right.text &&
        left.ts === right.ts &&
        (left.contextKey ?? null) === (right.contextKey ?? null) &&
        (left.trusted ?? true) === (right.trusted ?? true) &&
        areDeliveryContextsEqual(left.deliveryContext, right.deliveryContext));
}
function consumeSystemEventEntries(sessionKey, consumedEntries) {
    const key = requireSessionKey(sessionKey);
    const entry = getSessionQueue(key);
    if (!entry || entry.queue.length === 0 || consumedEntries.length === 0) {
        return [];
    }
    if (consumedEntries.length > entry.queue.length ||
        !consumedEntries.every((event, index) => areSystemEventsEqual(entry.queue[index], event))) {
        return [];
    }
    const removed = entry.queue.splice(0, consumedEntries.length).map(cloneSystemEvent);
    if (entry.queue.length === 0) {
        entry.lastText = null;
        entry.lastContextKey = null;
        queues.delete(key);
    }
    else {
        const newest = entry.queue[entry.queue.length - 1];
        entry.lastText = newest.text;
        entry.lastContextKey = newest.contextKey ?? null;
    }
    return removed;
}
function drainSystemEvents(sessionKey) {
    return drainSystemEventEntries(sessionKey).map((event) => event.text);
}
function peekSystemEventEntries(sessionKey) {
    return getSessionQueue(sessionKey)?.queue.map(cloneSystemEvent) ?? [];
}
function peekSystemEvents(sessionKey) {
    return peekSystemEventEntries(sessionKey).map((event) => event.text);
}
function hasSystemEvents(sessionKey) {
    return (getSessionQueue(sessionKey)?.queue.length ?? 0) > 0;
}
function resolveSystemEventDeliveryContext(events) {
    let resolved;
    for (const event of events) {
        resolved = (0, delivery_context_shared_js_1.mergeDeliveryContext)(event.deliveryContext, resolved);
    }
    return resolved;
}
function resetSystemEventsForTest() {
    queues.clear();
}
