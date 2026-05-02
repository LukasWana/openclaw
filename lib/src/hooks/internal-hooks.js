"use strict";
/**
 * Hook system for OpenClaw agent events
 *
 * Provides an extensible event-driven hook system for agent events
 * like command processing, session lifecycle, etc.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerInternalHook = registerInternalHook;
exports.unregisterInternalHook = unregisterInternalHook;
exports.clearInternalHooks = clearInternalHooks;
exports.setInternalHooksEnabled = setInternalHooksEnabled;
exports.getRegisteredEventKeys = getRegisteredEventKeys;
exports.hasInternalHookListeners = hasInternalHookListeners;
exports.triggerInternalHook = triggerInternalHook;
exports.createInternalHookEvent = createInternalHookEvent;
exports.isAgentBootstrapEvent = isAgentBootstrapEvent;
exports.isGatewayStartupEvent = isGatewayStartupEvent;
exports.isMessageReceivedEvent = isMessageReceivedEvent;
exports.isMessageSentEvent = isMessageSentEvent;
exports.isMessageTranscribedEvent = isMessageTranscribedEvent;
exports.isMessagePreprocessedEvent = isMessagePreprocessedEvent;
exports.isSessionPatchEvent = isSessionPatchEvent;
const errors_js_1 = require("../infra/errors.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const global_singleton_js_1 = require("../shared/global-singleton.js");
/**
 * Registry of hook handlers by event key.
 *
 * Uses a globalThis singleton so that registerInternalHook and
 * triggerInternalHook always share the same Map even when the bundler
 * emits multiple copies of this module into separate chunks (bundle
 * splitting). Without the singleton, handlers registered in one chunk
 * are invisible to triggerInternalHook in another chunk, causing hooks
 * to silently fire with zero handlers.
 */
const INTERNAL_HOOK_HANDLERS_KEY = Symbol.for("openclaw.internalHookHandlers");
const handlers = (0, global_singleton_js_1.resolveGlobalSingleton)(INTERNAL_HOOK_HANDLERS_KEY, () => new Map());
const INTERNAL_HOOKS_ENABLED_KEY = Symbol.for("openclaw.internalHooksEnabled");
const internalHooksEnabledState = (0, global_singleton_js_1.resolveGlobalSingleton)(INTERNAL_HOOKS_ENABLED_KEY, () => ({ enabled: true }));
const log = (0, subsystem_js_1.createSubsystemLogger)("internal-hooks");
/**
 * Register a hook handler for a specific event type or event:action combination
 *
 * @param eventKey - Event type (e.g., 'command') or specific action (e.g., 'command:new')
 * @param handler - Function to call when the event is triggered
 *
 * @example
 * ```ts
 * // Listen to all command events
 * registerInternalHook('command', async (event) => {
 *   console.log('Command:', event.action);
 * });
 *
 * // Listen only to /new commands
 * registerInternalHook('command:new', async (event) => {
 *   await saveSessionToMemory(event);
 * });
 * ```
 */
function registerInternalHook(eventKey, handler) {
    if (!handlers.has(eventKey)) {
        handlers.set(eventKey, []);
    }
    handlers.get(eventKey).push(handler);
}
/**
 * Unregister a specific hook handler
 *
 * @param eventKey - Event key the handler was registered for
 * @param handler - The handler function to remove
 */
function unregisterInternalHook(eventKey, handler) {
    const eventHandlers = handlers.get(eventKey);
    if (!eventHandlers) {
        return;
    }
    const index = eventHandlers.indexOf(handler);
    if (index !== -1) {
        eventHandlers.splice(index, 1);
    }
    // Clean up empty handler arrays
    if (eventHandlers.length === 0) {
        handlers.delete(eventKey);
    }
}
/**
 * Clear all registered hooks (useful for testing)
 */
function clearInternalHooks() {
    handlers.clear();
}
function setInternalHooksEnabled(enabled) {
    internalHooksEnabledState.enabled = enabled;
}
/**
 * Get all registered event keys (useful for debugging)
 */
function getRegisteredEventKeys() {
    return Array.from(handlers.keys());
}
function hasInternalHookListeners(type, action) {
    return ((handlers.get(type)?.length ?? 0) > 0 || (handlers.get(`${type}:${action}`)?.length ?? 0) > 0);
}
/**
 * Trigger a hook event
 *
 * Calls all handlers registered for:
 * 1. The general event type (e.g., 'command')
 * 2. The specific event:action combination (e.g., 'command:new')
 *
 * Handlers are called in registration order. Errors are caught and logged
 * but don't prevent other handlers from running.
 *
 * @param event - The event to trigger
 */
async function triggerInternalHook(event) {
    if (!internalHooksEnabledState.enabled) {
        return;
    }
    if (!hasInternalHookListeners(event.type, event.action)) {
        return;
    }
    const typeHandlers = handlers.get(event.type) ?? [];
    const specificHandlers = handlers.get(`${event.type}:${event.action}`) ?? [];
    const allHandlers = [...typeHandlers, ...specificHandlers];
    for (const handler of allHandlers) {
        try {
            await handler(event);
        }
        catch (err) {
            const message = (0, errors_js_1.formatErrorMessage)(err);
            log.error(`Hook error [${event.type}:${event.action}]: ${message}`);
        }
    }
}
/**
 * Create a hook event with common fields filled in
 *
 * @param type - The event type
 * @param action - The action within that type
 * @param sessionKey - The session key
 * @param context - Additional context
 */
function createInternalHookEvent(type, action, sessionKey, context = {}) {
    return {
        type,
        action,
        sessionKey,
        context,
        timestamp: new Date(),
        messages: [],
    };
}
function isHookEventTypeAndAction(event, type, action) {
    return event.type === type && event.action === action;
}
function getHookContext(event) {
    const context = event.context;
    if (!context || typeof context !== "object") {
        return null;
    }
    return context;
}
function hasStringContextField(context, key) {
    return typeof context[key] === "string";
}
function hasBooleanContextField(context, key) {
    return typeof context[key] === "boolean";
}
function isAgentBootstrapEvent(event) {
    if (!isHookEventTypeAndAction(event, "agent", "bootstrap")) {
        return false;
    }
    const context = getHookContext(event);
    if (!context) {
        return false;
    }
    if (!hasStringContextField(context, "workspaceDir")) {
        return false;
    }
    return Array.isArray(context.bootstrapFiles);
}
function isGatewayStartupEvent(event) {
    if (!isHookEventTypeAndAction(event, "gateway", "startup")) {
        return false;
    }
    return Boolean(getHookContext(event));
}
function isMessageReceivedEvent(event) {
    if (!isHookEventTypeAndAction(event, "message", "received")) {
        return false;
    }
    const context = getHookContext(event);
    if (!context) {
        return false;
    }
    return hasStringContextField(context, "from") && hasStringContextField(context, "channelId");
}
function isMessageSentEvent(event) {
    if (!isHookEventTypeAndAction(event, "message", "sent")) {
        return false;
    }
    const context = getHookContext(event);
    if (!context) {
        return false;
    }
    return (hasStringContextField(context, "to") &&
        hasStringContextField(context, "channelId") &&
        hasBooleanContextField(context, "success"));
}
function isMessageTranscribedEvent(event) {
    if (!isHookEventTypeAndAction(event, "message", "transcribed")) {
        return false;
    }
    const context = getHookContext(event);
    if (!context) {
        return false;
    }
    return (hasStringContextField(context, "transcript") && hasStringContextField(context, "channelId"));
}
function isMessagePreprocessedEvent(event) {
    if (!isHookEventTypeAndAction(event, "message", "preprocessed")) {
        return false;
    }
    const context = getHookContext(event);
    if (!context) {
        return false;
    }
    return hasStringContextField(context, "channelId");
}
function isSessionPatchEvent(event) {
    if (!isHookEventTypeAndAction(event, "session", "patch")) {
        return false;
    }
    const context = getHookContext(event);
    if (!context) {
        return false;
    }
    return (typeof context.patch === "object" &&
        context.patch !== null &&
        typeof context.cfg === "object" &&
        context.cfg !== null &&
        typeof context.sessionEntry === "object" &&
        context.sessionEntry !== null);
}
