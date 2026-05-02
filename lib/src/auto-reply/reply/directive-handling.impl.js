"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleDirectiveOnly = handleDirectiveOnly;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const bash_tools_exec_runtime_js_1 = require("../../agents/bash-tools.exec-runtime.js");
const exec_defaults_js_1 = require("../../agents/exec-defaults.js");
const fast_mode_js_1 = require("../../agents/fast-mode.js");
const sandbox_js_1 = require("../../agents/sandbox.js");
const sessions_js_1 = require("../../config/sessions.js");
const system_events_js_1 = require("../../infra/system-events.js");
const level_overrides_js_1 = require("../../sessions/level-overrides.js");
const model_overrides_js_1 = require("../../sessions/model-overrides.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const thinking_js_1 = require("../thinking.js");
const directive_handling_model_selection_js_1 = require("./directive-handling.model-selection.js");
const directive_handling_model_js_1 = require("./directive-handling.model.js");
const directive_handling_queue_validation_js_1 = require("./directive-handling.queue-validation.js");
const directive_handling_shared_js_1 = require("./directive-handling.shared.js");
const queue_js_1 = require("./queue.js");
async function handleDirectiveOnly(params) {
    const { directives, sessionEntry, sessionStore, sessionKey, storePath, elevatedEnabled, elevatedAllowed, defaultProvider, defaultModel, aliasIndex, allowedModelKeys, allowedModelCatalog, resetModelOverride, provider, model, initialModelLabel, formatModelSwitchEvent, currentThinkLevel, currentFastMode, currentVerboseLevel, currentReasoningLevel, currentElevatedLevel, } = params;
    const delegatedTraceAllowed = (params.gatewayClientScopes ?? []).includes("operator.admin");
    if (directives.hasTraceDirective && !params.senderIsOwner && !delegatedTraceAllowed) {
        return {
            text: "❌ /trace is restricted to owners and gateway clients with operator.admin scope.",
        };
    }
    const activeAgentId = (0, agent_scope_js_1.resolveSessionAgentId)({
        sessionKey: params.sessionKey,
        config: params.cfg,
    });
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(params.cfg, activeAgentId);
    const runtimeIsSandboxed = (0, sandbox_js_1.resolveSandboxRuntimeStatus)({
        cfg: params.cfg,
        sessionKey: params.sessionKey,
    }).sandboxed;
    const shouldHintDirectRuntime = directives.hasElevatedDirective && !runtimeIsSandboxed;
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
    const modelInfo = await (0, directive_handling_model_js_1.maybeHandleModelDirectiveInfo)({
        directives,
        cfg: params.cfg,
        agentDir,
        activeAgentId,
        provider,
        model,
        defaultProvider,
        defaultModel,
        aliasIndex,
        allowedModelCatalog,
        resetModelOverride,
        surface: params.surface,
        sessionEntry,
    });
    if (modelInfo) {
        return modelInfo;
    }
    const modelResolution = (0, directive_handling_model_selection_js_1.resolveModelSelectionFromDirective)({
        directives,
        cfg: params.cfg,
        agentDir,
        defaultProvider,
        defaultModel,
        aliasIndex,
        allowedModelKeys,
        allowedModelCatalog,
        provider,
    });
    if (modelResolution.errorText) {
        return { text: modelResolution.errorText };
    }
    const modelSelection = modelResolution.modelSelection;
    const profileOverride = modelResolution.profileOverride;
    const resolvedProvider = modelSelection?.provider ?? provider;
    const resolvedModel = modelSelection?.model ?? model;
    const fastModeState = (0, fast_mode_js_1.resolveFastModeState)({
        cfg: params.cfg,
        provider: resolvedProvider,
        model: resolvedModel,
        agentId: activeAgentId,
        sessionEntry,
    });
    const effectiveFastMode = directives.fastMode ?? currentFastMode ?? fastModeState.enabled;
    const effectiveFastModeSource = directives.fastMode !== undefined ? "session" : fastModeState.source;
    if (directives.hasThinkDirective && !directives.thinkLevel) {
        // If no argument was provided, show the current level
        if (!directives.rawThinkLevel) {
            const level = currentThinkLevel ?? "off";
            return {
                text: (0, directive_handling_shared_js_1.withOptions)(`Current thinking level: ${level}.`, (0, thinking_js_1.formatThinkingLevels)(resolvedProvider, resolvedModel)),
            };
        }
        return {
            text: `Unrecognized thinking level "${directives.rawThinkLevel}". Valid levels: ${(0, thinking_js_1.formatThinkingLevels)(resolvedProvider, resolvedModel)}.`,
        };
    }
    if (directives.hasVerboseDirective && !directives.verboseLevel) {
        if (!directives.rawVerboseLevel) {
            const level = currentVerboseLevel ?? "off";
            return {
                text: (0, directive_handling_shared_js_1.withOptions)(`Current verbose level: ${level}.`, "on, full, off"),
            };
        }
        return {
            text: `Unrecognized verbose level "${directives.rawVerboseLevel}". Valid levels: off, on, full.`,
        };
    }
    if (directives.hasTraceDirective && !directives.traceLevel) {
        if (!directives.rawTraceLevel) {
            const level = sessionEntry.traceLevel ?? "off";
            return {
                text: (0, directive_handling_shared_js_1.withOptions)(`Current trace level: ${level}.`, "on, off, raw"),
            };
        }
        return {
            text: `Unrecognized trace level "${directives.rawTraceLevel}". Valid levels: off, on, raw.`,
        };
    }
    if (directives.hasFastDirective && directives.fastMode === undefined) {
        if (!directives.rawFastMode ||
            (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(directives.rawFastMode) === "status") {
            const sourceSuffix = effectiveFastModeSource === "config"
                ? " (config)"
                : effectiveFastModeSource === "default"
                    ? " (default)"
                    : "";
            return {
                text: (0, directive_handling_shared_js_1.withOptions)(`Current fast mode: ${effectiveFastMode ? "on" : "off"}${sourceSuffix}.`, "status, on, off"),
            };
        }
        return {
            text: `Unrecognized fast mode "${directives.rawFastMode}". Valid levels: status, on, off.`,
        };
    }
    if (directives.hasReasoningDirective && !directives.reasoningLevel) {
        if (!directives.rawReasoningLevel) {
            const level = currentReasoningLevel ?? "off";
            return {
                text: (0, directive_handling_shared_js_1.withOptions)(`Current reasoning level: ${level}.`, "on, off, stream"),
            };
        }
        return {
            text: `Unrecognized reasoning level "${directives.rawReasoningLevel}". Valid levels: on, off, stream.`,
        };
    }
    if (directives.hasElevatedDirective && !directives.elevatedLevel) {
        if (!directives.rawElevatedLevel) {
            if (!elevatedEnabled || !elevatedAllowed) {
                return {
                    text: (0, directive_handling_shared_js_1.formatElevatedUnavailableText)({
                        runtimeSandboxed: runtimeIsSandboxed,
                        failures: params.elevatedFailures,
                        sessionKey: params.sessionKey,
                    }),
                };
            }
            const level = currentElevatedLevel ?? "off";
            return {
                text: [
                    (0, directive_handling_shared_js_1.withOptions)(`Current elevated level: ${level}.`, "on, off, ask, full"),
                    shouldHintDirectRuntime ? (0, directive_handling_shared_js_1.formatElevatedRuntimeHint)() : null,
                ]
                    .filter(Boolean)
                    .join("\n"),
            };
        }
        return {
            text: `Unrecognized elevated level "${directives.rawElevatedLevel}". Valid levels: off, on, ask, full.`,
        };
    }
    if (directives.hasElevatedDirective && (!elevatedEnabled || !elevatedAllowed)) {
        return {
            text: (0, directive_handling_shared_js_1.formatElevatedUnavailableText)({
                runtimeSandboxed: runtimeIsSandboxed,
                failures: params.elevatedFailures,
                sessionKey: params.sessionKey,
            }),
        };
    }
    if (directives.hasExecDirective) {
        if (directives.invalidExecHost) {
            return {
                text: `Unrecognized exec host "${directives.rawExecHost ?? ""}". Valid hosts: auto, sandbox, gateway, node.`,
            };
        }
        if (directives.invalidExecSecurity) {
            return {
                text: `Unrecognized exec security "${directives.rawExecSecurity ?? ""}". Valid: deny, allowlist, full.`,
            };
        }
        if (directives.invalidExecAsk) {
            return {
                text: `Unrecognized exec ask "${directives.rawExecAsk ?? ""}". Valid: off, on-miss, always.`,
            };
        }
        if (directives.invalidExecNode) {
            return {
                text: "Exec node requires a value.",
            };
        }
        if (!directives.hasExecOptions) {
            const execDefaults = (0, exec_defaults_js_1.resolveExecDefaults)({
                cfg: params.cfg,
                sessionEntry,
                agentId: activeAgentId,
                sandboxAvailable: runtimeIsSandboxed,
            });
            const nodeLabel = execDefaults.node ? `node=${execDefaults.node}` : "node=(unset)";
            return {
                text: (0, directive_handling_shared_js_1.withOptions)(`Current exec defaults: host=${(0, bash_tools_exec_runtime_js_1.renderExecTargetLabel)(execDefaults.host)}, effective=${execDefaults.effectiveHost}, security=${execDefaults.security}, ask=${execDefaults.ask}, ${nodeLabel}.`, "host=auto|sandbox|gateway|node, security=deny|allowlist|full, ask=off|on-miss|always, node=<id>"),
            };
        }
    }
    const queueAck = (0, directive_handling_queue_validation_js_1.maybeHandleQueueDirective)({
        directives,
        cfg: params.cfg,
        channel: provider,
        sessionEntry,
    });
    if (queueAck) {
        return queueAck;
    }
    if (directives.hasThinkDirective &&
        directives.thinkLevel === "xhigh" &&
        !(0, thinking_js_1.supportsXHighThinking)(resolvedProvider, resolvedModel)) {
        return {
            text: `Thinking level "xhigh" is only supported for ${(0, thinking_js_1.formatXHighModelHint)()}.`,
        };
    }
    const nextThinkLevel = directives.hasThinkDirective
        ? directives.thinkLevel
        : (sessionEntry?.thinkingLevel ?? currentThinkLevel);
    const shouldDowngradeXHigh = !directives.hasThinkDirective &&
        nextThinkLevel === "xhigh" &&
        !(0, thinking_js_1.supportsXHighThinking)(resolvedProvider, resolvedModel);
    const prevElevatedLevel = currentElevatedLevel ??
        sessionEntry.elevatedLevel ??
        (elevatedAllowed ? "on" : "off");
    const prevReasoningLevel = currentReasoningLevel ?? sessionEntry.reasoningLevel ?? "off";
    let elevatedChanged = directives.hasElevatedDirective &&
        directives.elevatedLevel !== undefined &&
        elevatedEnabled &&
        elevatedAllowed;
    let modelSelectionUpdated = false;
    const shouldPersistSessionEntry = (directives.hasThinkDirective && Boolean(directives.thinkLevel)) ||
        (directives.hasFastDirective && directives.fastMode !== undefined) ||
        (directives.hasVerboseDirective &&
            Boolean(directives.verboseLevel) &&
            allowInternalVerbosePersistence) ||
        (directives.hasTraceDirective && Boolean(directives.traceLevel)) ||
        (directives.hasReasoningDirective && Boolean(directives.reasoningLevel)) ||
        (directives.hasElevatedDirective && Boolean(directives.elevatedLevel)) ||
        (directives.hasExecDirective && directives.hasExecOptions && allowInternalExecPersistence) ||
        Boolean(modelSelection) ||
        directives.hasQueueDirective ||
        shouldDowngradeXHigh;
    const fastModeChanged = directives.hasFastDirective &&
        directives.fastMode !== undefined &&
        directives.fastMode !== currentFastMode;
    let reasoningChanged = directives.hasReasoningDirective && directives.reasoningLevel !== undefined;
    if (shouldPersistSessionEntry) {
        if (directives.hasThinkDirective && directives.thinkLevel) {
            sessionEntry.thinkingLevel = directives.thinkLevel;
        }
        if (directives.hasFastDirective && directives.fastMode !== undefined) {
            sessionEntry.fastMode = directives.fastMode;
        }
        if (shouldDowngradeXHigh) {
            sessionEntry.thinkingLevel = "high";
        }
        if (directives.hasVerboseDirective &&
            directives.verboseLevel &&
            allowInternalVerbosePersistence) {
            (0, level_overrides_js_1.applyVerboseOverride)(sessionEntry, directives.verboseLevel);
        }
        if (directives.hasTraceDirective && directives.traceLevel) {
            (0, level_overrides_js_1.applyTraceOverride)(sessionEntry, directives.traceLevel);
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
                directives.reasoningLevel !== prevReasoningLevel && directives.reasoningLevel !== undefined;
        }
        if (directives.hasElevatedDirective && directives.elevatedLevel) {
            // Unlike other toggles, elevated defaults can be "on".
            // Persist "off" explicitly so `/elevated off` actually overrides defaults.
            sessionEntry.elevatedLevel = directives.elevatedLevel;
            elevatedChanged =
                elevatedChanged ||
                    (directives.elevatedLevel !== prevElevatedLevel && directives.elevatedLevel !== undefined);
        }
        if (directives.hasExecDirective && directives.hasExecOptions && allowInternalExecPersistence) {
            if (directives.execHost) {
                sessionEntry.execHost = directives.execHost;
            }
            if (directives.execSecurity) {
                sessionEntry.execSecurity = directives.execSecurity;
            }
            if (directives.execAsk) {
                sessionEntry.execAsk = directives.execAsk;
            }
            if (directives.execNode) {
                sessionEntry.execNode = directives.execNode;
            }
        }
        if (modelSelection) {
            const applied = (0, model_overrides_js_1.applyModelOverrideToSessionEntry)({
                entry: sessionEntry,
                selection: modelSelection,
                profileOverride,
                markLiveSwitchPending: true,
            });
            modelSelectionUpdated = applied.updated;
        }
        if (directives.hasQueueDirective && directives.queueReset) {
            delete sessionEntry.queueMode;
            delete sessionEntry.queueDebounceMs;
            delete sessionEntry.queueCap;
            delete sessionEntry.queueDrop;
        }
        else if (directives.hasQueueDirective) {
            if (directives.queueMode) {
                sessionEntry.queueMode = directives.queueMode;
            }
            if (typeof directives.debounceMs === "number") {
                sessionEntry.queueDebounceMs = directives.debounceMs;
            }
            if (typeof directives.cap === "number") {
                sessionEntry.queueCap = directives.cap;
            }
            if (directives.dropPolicy) {
                sessionEntry.queueDrop = directives.dropPolicy;
            }
        }
        sessionEntry.updatedAt = Date.now();
        sessionStore[sessionKey] = sessionEntry;
        if (storePath) {
            await (0, sessions_js_1.updateSessionStore)(storePath, (store) => {
                store[sessionKey] = sessionEntry;
            });
        }
        if (modelSelection && modelSelectionUpdated && sessionKey) {
            // `/model` should retarget queued/future work without interrupting the
            // active run. Refresh queued followups so they pick up the persisted
            // selection once the current turn finishes.
            (0, queue_js_1.refreshQueuedFollowupSession)({
                key: sessionKey,
                nextProvider: modelSelection.provider,
                nextModel: modelSelection.model,
                nextAuthProfileId: profileOverride,
                nextAuthProfileIdSource: profileOverride ? "user" : undefined,
            });
        }
    }
    if (modelSelection) {
        const nextLabel = `${modelSelection.provider}/${modelSelection.model}`;
        if (nextLabel !== initialModelLabel) {
            (0, system_events_js_1.enqueueSystemEvent)(formatModelSwitchEvent(nextLabel, modelSelection.alias), {
                sessionKey,
                contextKey: `model:${nextLabel}`,
            });
        }
    }
    (0, directive_handling_shared_js_1.enqueueModeSwitchEvents)({
        enqueueSystemEvent: system_events_js_1.enqueueSystemEvent,
        sessionEntry,
        sessionKey,
        elevatedChanged,
        reasoningChanged,
    });
    const parts = [];
    if (directives.hasThinkDirective && directives.thinkLevel) {
        parts.push(directives.thinkLevel === "off"
            ? "Thinking disabled."
            : `Thinking level set to ${directives.thinkLevel}.`);
    }
    if (directives.hasFastDirective && directives.fastMode !== undefined) {
        parts.push(directives.fastMode
            ? (0, directive_handling_shared_js_1.formatDirectiveAck)("Fast mode enabled.")
            : (0, directive_handling_shared_js_1.formatDirectiveAck)("Fast mode disabled."));
    }
    if (directives.hasVerboseDirective && directives.verboseLevel) {
        parts.push(!allowInternalVerbosePersistence
            ? (0, directive_handling_shared_js_1.formatDirectiveAck)((0, directive_handling_shared_js_1.formatInternalVerboseCurrentReplyOnlyText)())
            : directives.verboseLevel === "off"
                ? (0, directive_handling_shared_js_1.formatDirectiveAck)("Verbose logging disabled.")
                : directives.verboseLevel === "full"
                    ? (0, directive_handling_shared_js_1.formatDirectiveAck)("Verbose logging set to full.")
                    : (0, directive_handling_shared_js_1.formatDirectiveAck)("Verbose logging enabled."));
    }
    if (directives.hasTraceDirective && directives.traceLevel) {
        parts.push(directives.traceLevel === "off"
            ? (0, directive_handling_shared_js_1.formatDirectiveAck)("Trace disabled.")
            : directives.traceLevel === "raw"
                ? (0, directive_handling_shared_js_1.formatDirectiveAck)("Trace set to raw. Warning: trace output may contain sensitive information.")
                : (0, directive_handling_shared_js_1.formatDirectiveAck)("Trace enabled. Warning: trace output may contain sensitive information."));
    }
    if (directives.hasVerboseDirective &&
        directives.verboseLevel &&
        !allowInternalVerbosePersistence) {
        parts.push((0, directive_handling_shared_js_1.formatDirectiveAck)((0, directive_handling_shared_js_1.formatInternalVerbosePersistenceDeniedText)()));
    }
    if (directives.hasReasoningDirective && directives.reasoningLevel) {
        parts.push(directives.reasoningLevel === "off"
            ? (0, directive_handling_shared_js_1.formatDirectiveAck)("Reasoning visibility disabled.")
            : directives.reasoningLevel === "stream"
                ? (0, directive_handling_shared_js_1.formatDirectiveAck)("Reasoning stream enabled (Telegram only).")
                : (0, directive_handling_shared_js_1.formatDirectiveAck)("Reasoning visibility enabled."));
    }
    if (directives.hasElevatedDirective && directives.elevatedLevel) {
        parts.push(directives.elevatedLevel === "off"
            ? (0, directive_handling_shared_js_1.formatDirectiveAck)("Elevated mode disabled.")
            : directives.elevatedLevel === "full"
                ? (0, directive_handling_shared_js_1.formatDirectiveAck)("Elevated mode set to full (auto-approve).")
                : (0, directive_handling_shared_js_1.formatDirectiveAck)("Elevated mode set to ask (approvals may still apply)."));
        if (shouldHintDirectRuntime) {
            parts.push((0, directive_handling_shared_js_1.formatElevatedRuntimeHint)());
        }
    }
    if (directives.hasExecDirective && directives.hasExecOptions && allowInternalExecPersistence) {
        const execParts = [];
        if (directives.execHost) {
            execParts.push(`host=${directives.execHost}`);
        }
        if (directives.execSecurity) {
            execParts.push(`security=${directives.execSecurity}`);
        }
        if (directives.execAsk) {
            execParts.push(`ask=${directives.execAsk}`);
        }
        if (directives.execNode) {
            execParts.push(`node=${directives.execNode}`);
        }
        if (execParts.length > 0) {
            parts.push((0, directive_handling_shared_js_1.formatDirectiveAck)(`Exec defaults set (${execParts.join(", ")}).`));
        }
    }
    if (directives.hasExecDirective && directives.hasExecOptions && !allowInternalExecPersistence) {
        parts.push((0, directive_handling_shared_js_1.formatDirectiveAck)((0, directive_handling_shared_js_1.formatInternalExecPersistenceDeniedText)()));
    }
    if (shouldDowngradeXHigh) {
        parts.push(`Thinking level set to high (xhigh not supported for ${resolvedProvider}/${resolvedModel}).`);
    }
    if (modelSelection) {
        const label = `${modelSelection.provider}/${modelSelection.model}`;
        const labelWithAlias = modelSelection.alias ? `${modelSelection.alias} (${label})` : label;
        parts.push(modelSelection.isDefault
            ? `Model reset to default (${labelWithAlias}).`
            : `Model set to ${labelWithAlias}.`);
        if (profileOverride) {
            parts.push(`Auth profile set to ${profileOverride}.`);
        }
    }
    if (directives.hasQueueDirective && directives.queueMode) {
        parts.push((0, directive_handling_shared_js_1.formatDirectiveAck)(`Queue mode set to ${directives.queueMode}.`));
    }
    else if (directives.hasQueueDirective && directives.queueReset) {
        parts.push((0, directive_handling_shared_js_1.formatDirectiveAck)("Queue mode reset to default."));
    }
    if (directives.hasQueueDirective && typeof directives.debounceMs === "number") {
        parts.push((0, directive_handling_shared_js_1.formatDirectiveAck)(`Queue debounce set to ${directives.debounceMs}ms.`));
    }
    if (directives.hasQueueDirective && typeof directives.cap === "number") {
        parts.push((0, directive_handling_shared_js_1.formatDirectiveAck)(`Queue cap set to ${directives.cap}.`));
    }
    if (directives.hasQueueDirective && directives.dropPolicy) {
        parts.push((0, directive_handling_shared_js_1.formatDirectiveAck)(`Queue drop set to ${directives.dropPolicy}.`));
    }
    if (fastModeChanged) {
        (0, system_events_js_1.enqueueSystemEvent)(`Fast mode ${sessionEntry.fastMode ? "enabled" : "disabled"}.`, {
            sessionKey,
            contextKey: `fast:${sessionEntry.fastMode ? "on" : "off"}`,
        });
    }
    const ack = parts.join(" ").trim();
    if (!ack && directives.hasStatusDirective) {
        return undefined;
    }
    return { text: ack || "OK." };
}
