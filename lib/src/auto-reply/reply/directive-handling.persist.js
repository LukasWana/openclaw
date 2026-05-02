"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.persistInlineDirectives = persistInlineDirectives;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const context_js_1 = require("../../agents/context.js");
const defaults_js_1 = require("../../agents/defaults.js");
const store_js_1 = require("../../config/sessions/store.js");
const system_events_js_1 = require("../../infra/system-events.js");
const level_overrides_js_1 = require("../../sessions/level-overrides.js");
const model_overrides_js_1 = require("../../sessions/model-overrides.js");
const directive_handling_model_selection_js_1 = require("./directive-handling.model-selection.js");
const directive_handling_shared_js_1 = require("./directive-handling.shared.js");
async function persistInlineDirectives(params) {
    const { directives, cfg, sessionEntry, sessionStore, sessionKey, storePath, elevatedEnabled, elevatedAllowed, defaultProvider, defaultModel, aliasIndex, allowedModelKeys, initialModelLabel, formatModelSwitchEvent, agentCfg, } = params;
    let { provider, model } = params;
    const allowInternalExecPersistence = (0, directive_handling_shared_js_1.canPersistInternalExecDirective)({
        messageProvider: params.messageProvider,
        surface: params.surface,
        gatewayClientScopes: params.gatewayClientScopes,
    });
    const allowInternalVerbosePersistence = (0, directive_handling_shared_js_1.canPersistInternalVerboseDirective)({
        messageProvider: params.messageProvider,
        surface: params.surface,
        gatewayClientScopes: params.gatewayClientScopes,
    });
    const delegatedTraceAllowed = (params.gatewayClientScopes ?? []).includes("operator.admin");
    const activeAgentId = sessionKey
        ? (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey, config: cfg })
        : (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(cfg, activeAgentId) ?? params.agentDir;
    if (sessionEntry && sessionStore && sessionKey) {
        const prevElevatedLevel = sessionEntry.elevatedLevel ??
            agentCfg?.elevatedDefault ??
            (elevatedAllowed ? "on" : "off");
        const prevReasoningLevel = sessionEntry.reasoningLevel ?? "off";
        let elevatedChanged = directives.hasElevatedDirective &&
            directives.elevatedLevel !== undefined &&
            elevatedEnabled &&
            elevatedAllowed;
        let reasoningChanged = directives.hasReasoningDirective && directives.reasoningLevel !== undefined;
        let updated = false;
        if (directives.hasThinkDirective && directives.thinkLevel) {
            sessionEntry.thinkingLevel = directives.thinkLevel;
            updated = true;
        }
        if (directives.hasVerboseDirective &&
            directives.verboseLevel &&
            allowInternalVerbosePersistence) {
            (0, level_overrides_js_1.applyVerboseOverride)(sessionEntry, directives.verboseLevel);
            updated = true;
        }
        if (directives.hasTraceDirective &&
            directives.traceLevel &&
            (params.senderIsOwner || delegatedTraceAllowed)) {
            (0, level_overrides_js_1.applyTraceOverride)(sessionEntry, directives.traceLevel);
            updated = true;
        }
        if (directives.hasReasoningDirective && directives.reasoningLevel) {
            if (directives.reasoningLevel === "off") {
                // Persist explicit off so it overrides model-capability defaults.
                sessionEntry.reasoningLevel = "off";
            }
            else {
                sessionEntry.reasoningLevel = directives.reasoningLevel;
            }
            reasoningChanged =
                reasoningChanged ||
                    (directives.reasoningLevel !== prevReasoningLevel &&
                        directives.reasoningLevel !== undefined);
            updated = true;
        }
        if (directives.hasElevatedDirective &&
            directives.elevatedLevel &&
            elevatedEnabled &&
            elevatedAllowed) {
            // Persist "off" explicitly so inline `/elevated off` overrides defaults.
            sessionEntry.elevatedLevel = directives.elevatedLevel;
            elevatedChanged =
                elevatedChanged ||
                    (directives.elevatedLevel !== prevElevatedLevel && directives.elevatedLevel !== undefined);
            updated = true;
        }
        if (directives.hasExecDirective && directives.hasExecOptions && allowInternalExecPersistence) {
            if (directives.execHost) {
                sessionEntry.execHost = directives.execHost;
                updated = true;
            }
            if (directives.execSecurity) {
                sessionEntry.execSecurity = directives.execSecurity;
                updated = true;
            }
            if (directives.execAsk) {
                sessionEntry.execAsk = directives.execAsk;
                updated = true;
            }
            if (directives.execNode) {
                sessionEntry.execNode = directives.execNode;
                updated = true;
            }
        }
        const modelDirective = directives.hasModelDirective && params.effectiveModelDirective
            ? params.effectiveModelDirective
            : undefined;
        if (modelDirective) {
            const modelResolution = (0, directive_handling_model_selection_js_1.resolveModelSelectionFromDirective)({
                directives: {
                    ...directives,
                    hasModelDirective: true,
                    rawModelDirective: modelDirective,
                },
                cfg,
                agentDir,
                defaultProvider,
                defaultModel,
                aliasIndex,
                allowedModelKeys,
                allowedModelCatalog: [],
                provider,
            });
            if (modelResolution.modelSelection) {
                const { updated: modelUpdated } = (0, model_overrides_js_1.applyModelOverrideToSessionEntry)({
                    entry: sessionEntry,
                    selection: modelResolution.modelSelection,
                    profileOverride: modelResolution.profileOverride,
                });
                provider = modelResolution.modelSelection.provider;
                model = modelResolution.modelSelection.model;
                const nextLabel = `${provider}/${model}`;
                if (nextLabel !== initialModelLabel) {
                    (0, system_events_js_1.enqueueSystemEvent)(formatModelSwitchEvent(nextLabel, modelResolution.modelSelection.alias), {
                        sessionKey,
                        contextKey: `model:${nextLabel}`,
                    });
                }
                updated = updated || modelUpdated;
            }
        }
        if (directives.hasQueueDirective && directives.queueReset) {
            delete sessionEntry.queueMode;
            delete sessionEntry.queueDebounceMs;
            delete sessionEntry.queueCap;
            delete sessionEntry.queueDrop;
            updated = true;
        }
        if (updated) {
            sessionEntry.updatedAt = Date.now();
            sessionStore[sessionKey] = sessionEntry;
            if (storePath) {
                await (0, store_js_1.updateSessionStore)(storePath, (store) => {
                    store[sessionKey] = sessionEntry;
                });
            }
            (0, directive_handling_shared_js_1.enqueueModeSwitchEvents)({
                enqueueSystemEvent: system_events_js_1.enqueueSystemEvent,
                sessionEntry,
                sessionKey,
                elevatedChanged,
                reasoningChanged,
            });
        }
    }
    return {
        provider,
        model,
        contextTokens: (0, context_js_1.resolveContextTokensForModel)({
            cfg,
            provider,
            model,
            contextTokensOverride: agentCfg?.contextTokens,
            allowAsyncLoad: false,
        }) ?? defaults_js_1.DEFAULT_CONTEXT_TOKENS,
    };
}
