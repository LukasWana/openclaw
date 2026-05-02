"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.persistSessionEntry = persistSessionEntry;
exports.prependInternalEventContext = prependInternalEventContext;
const store_js_1 = require("../../config/sessions/store.js");
const types_js_1 = require("../../config/sessions/types.js");
const internal_events_js_1 = require("../internal-events.js");
const internal_runtime_context_js_1 = require("../internal-runtime-context.js");
async function persistSessionEntry(params) {
    const persisted = await (0, store_js_1.updateSessionStore)(params.storePath, (store) => {
        const merged = (0, types_js_1.mergeSessionEntry)(store[params.sessionKey], params.entry);
        for (const field of params.clearedFields ?? []) {
            if (!Object.hasOwn(params.entry, field)) {
                Reflect.deleteProperty(merged, field);
            }
        }
        store[params.sessionKey] = merged;
        return merged;
    });
    params.sessionStore[params.sessionKey] = persisted;
}
function prependInternalEventContext(body, events) {
    if ((0, internal_runtime_context_js_1.hasInternalRuntimeContext)(body)) {
        return body;
    }
    const renderedEvents = (0, internal_events_js_1.formatAgentInternalEventsForPrompt)(events);
    if (!renderedEvents) {
        return body;
    }
    return [renderedEvents, body].filter(Boolean).join("\n\n");
}
