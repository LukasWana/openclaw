"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LiveSessionModelSwitchError = void 0;
exports.resolveLiveSessionModelSelection = resolveLiveSessionModelSelection;
exports.requestLiveSessionModelSwitch = requestLiveSessionModelSwitch;
exports.consumeLiveSessionModelSwitch = consumeLiveSessionModelSwitch;
exports.hasDifferentLiveSessionModelSelection = hasDifferentLiveSessionModelSelection;
exports.shouldTrackPersistedLiveSessionModelSelection = shouldTrackPersistedLiveSessionModelSelection;
exports.shouldSwitchToLiveModel = shouldSwitchToLiveModel;
exports.clearLiveModelSwitchPending = clearLiveModelSwitchPending;
const paths_js_1 = require("../config/sessions/paths.js");
const store_js_1 = require("../config/sessions/store.js");
const model_selection_js_1 = require("./model-selection.js");
const runs_js_1 = require("./pi-embedded-runner/runs.js");
var live_model_switch_error_js_1 = require("./live-model-switch-error.js");
Object.defineProperty(exports, "LiveSessionModelSwitchError", { enumerable: true, get: function () { return live_model_switch_error_js_1.LiveSessionModelSwitchError; } });
const string_coerce_js_1 = require("../shared/string-coerce.js");
function resolveLiveSessionModelSelection(params) {
    const sessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionKey);
    const cfg = params.cfg;
    if (!cfg || !sessionKey) {
        return null;
    }
    const agentId = (0, string_coerce_js_1.normalizeOptionalString)(params.agentId);
    const defaultModelRef = agentId
        ? (0, model_selection_js_1.resolveDefaultModelForAgent)({
            cfg,
            agentId,
        })
        : { provider: params.defaultProvider, model: params.defaultModel };
    const storePath = (0, paths_js_1.resolveStorePath)(cfg.session?.store, {
        agentId,
    });
    const entry = (0, store_js_1.loadSessionStore)(storePath, { skipCache: true })[sessionKey];
    const normalizedSelection = (0, model_selection_js_1.normalizeStoredOverrideModel)({
        providerOverride: entry?.providerOverride,
        modelOverride: entry?.modelOverride,
    });
    const persisted = (0, model_selection_js_1.resolvePersistedSelectedModelRef)({
        defaultProvider: defaultModelRef.provider,
        runtimeProvider: entry?.modelProvider,
        runtimeModel: entry?.model,
        overrideProvider: normalizedSelection.providerOverride,
        overrideModel: normalizedSelection.modelOverride,
    });
    const provider = persisted?.provider ??
        normalizedSelection.providerOverride ??
        entry?.providerOverride?.trim() ??
        defaultModelRef.provider;
    const model = persisted?.model ?? defaultModelRef.model;
    const authProfileId = (0, string_coerce_js_1.normalizeOptionalString)(entry?.authProfileOverride);
    return {
        provider,
        model,
        authProfileId,
        authProfileIdSource: authProfileId ? entry?.authProfileOverrideSource : undefined,
    };
}
function requestLiveSessionModelSwitch(params) {
    const sessionId = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionEntry?.sessionId);
    if (!sessionId) {
        return false;
    }
    const aborted = (0, runs_js_1.abortEmbeddedPiRun)(sessionId);
    if (!aborted) {
        return false;
    }
    (0, runs_js_1.requestEmbeddedRunModelSwitch)(sessionId, params.selection);
    return true;
}
function consumeLiveSessionModelSwitch(sessionId) {
    return (0, runs_js_1.consumeEmbeddedRunModelSwitch)(sessionId);
}
function hasDifferentLiveSessionModelSelection(current, next) {
    if (!next) {
        return false;
    }
    return (current.provider !== next.provider ||
        current.model !== next.model ||
        (0, string_coerce_js_1.normalizeOptionalString)(current.authProfileId) !== next.authProfileId ||
        ((0, string_coerce_js_1.normalizeOptionalString)(current.authProfileId) ? current.authProfileIdSource : undefined) !==
            next.authProfileIdSource);
}
function shouldTrackPersistedLiveSessionModelSelection(current, persisted) {
    return !hasDifferentLiveSessionModelSelection(current, persisted);
}
/**
 * Check whether a user-initiated live model switch is pending for the given
 * session.  Returns the persisted model selection when the session's
 * `liveModelSwitchPending` flag is `true` AND the persisted selection differs
 * from the currently running model; otherwise returns `undefined`.
 *
 * When the flag is set but the current model already matches the persisted
 * selection (e.g. the switch was applied as an override and the current
 * attempt is already using the new model), the flag is consumed (cleared)
 * eagerly to prevent it from persisting as stale state.
 *
 * **Deferral semantics:** The caller in `run.ts` only acts on the returned
 * selection when `canRestartForLiveSwitch` is `true`.  If the run cannot
 * restart (e.g. a tool call is in progress), the flag intentionally remains
 * set so the switch fires on the next clean retry opportunity — even if that
 * falls into a subsequent user turn.
 *
 * This replaces the previous approach that used an in-memory map
 * (`consumeEmbeddedRunModelSwitch`) which could not distinguish between
 * user-initiated `/model` switches and system-initiated fallback rotations.
 */
function shouldSwitchToLiveModel(params) {
    const sessionKey = params.sessionKey?.trim();
    const cfg = params.cfg;
    if (!cfg || !sessionKey) {
        return undefined;
    }
    const storePath = (0, paths_js_1.resolveStorePath)(cfg.session?.store, {
        agentId: params.agentId?.trim(),
    });
    const entry = (0, store_js_1.loadSessionStore)(storePath, { skipCache: true })[sessionKey];
    if (!entry?.liveModelSwitchPending) {
        return undefined;
    }
    const persisted = resolveLiveSessionModelSelection({
        cfg,
        sessionKey,
        agentId: params.agentId,
        defaultProvider: params.defaultProvider,
        defaultModel: params.defaultModel,
    });
    if (!hasDifferentLiveSessionModelSelection({
        provider: params.currentProvider,
        model: params.currentModel,
        authProfileId: params.currentAuthProfileId,
        authProfileIdSource: params.currentAuthProfileIdSource,
    }, persisted)) {
        // Current model already matches the persisted selection — the switch has
        // effectively been applied.  Clear the stale flag so subsequent fallback
        // iterations don't re-evaluate it.
        clearLiveModelSwitchPending({
            cfg,
            sessionKey,
            agentId: params.agentId,
        }).catch(() => {
            /* best-effort — fs/lock errors are non-fatal here */
        });
        return undefined;
    }
    return persisted ?? undefined;
}
/**
 * Clear the `liveModelSwitchPending` flag from the session entry on disk so
 * subsequent retry iterations do not re-trigger the switch.
 */
async function clearLiveModelSwitchPending(params) {
    const sessionKey = params.sessionKey?.trim();
    const cfg = params.cfg;
    if (!cfg || !sessionKey) {
        return;
    }
    const storePath = (0, paths_js_1.resolveStorePath)(cfg.session?.store, {
        agentId: params.agentId?.trim(),
    });
    if (!storePath) {
        return;
    }
    await (0, store_js_1.updateSessionStore)(storePath, (store) => {
        const entry = store[sessionKey];
        if (entry) {
            delete entry.liveModelSwitchPending;
        }
    });
}
