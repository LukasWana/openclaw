"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveStoredModelOverride = resolveStoredModelOverride;
const model_selection_js_1 = require("../../agents/model-selection.js");
const session_conversation_js_1 = require("../../channels/plugins/session-conversation.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function resolveParentSessionKeyCandidate(params) {
    const explicit = (0, string_coerce_js_1.normalizeOptionalString)(params.parentSessionKey);
    if (explicit && explicit !== params.sessionKey) {
        return explicit;
    }
    const derived = (0, session_conversation_js_1.resolveSessionParentSessionKey)(params.sessionKey);
    if (derived && derived !== params.sessionKey) {
        return derived;
    }
    return null;
}
function resolveStoredModelOverride(params) {
    const direct = (0, model_selection_js_1.resolvePersistedOverrideModelRef)({
        defaultProvider: params.defaultProvider,
        overrideProvider: params.sessionEntry?.providerOverride,
        overrideModel: params.sessionEntry?.modelOverride,
    });
    if (direct) {
        return { ...direct, source: "session" };
    }
    const parentKey = resolveParentSessionKeyCandidate({
        sessionKey: params.sessionKey,
        parentSessionKey: params.parentSessionKey,
    });
    if (!parentKey || !params.sessionStore) {
        return null;
    }
    const parentEntry = params.sessionStore[parentKey];
    const parentOverride = (0, model_selection_js_1.resolvePersistedOverrideModelRef)({
        defaultProvider: params.defaultProvider,
        overrideProvider: parentEntry?.providerOverride,
        overrideModel: parentEntry?.modelOverride,
    });
    if (!parentOverride) {
        return null;
    }
    return { ...parentOverride, source: "parent" };
}
