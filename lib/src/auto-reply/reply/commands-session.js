"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleStopCommand = exports.handleAbortTrigger = exports.handleRestartCommand = exports.handleSessionCommand = exports.handleFastCommand = exports.handleUsageCommand = exports.handleSendPolicyCommand = exports.handleActivationCommand = void 0;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const fast_mode_js_1 = require("../../agents/fast-mode.js");
const conversation_bindings_js_1 = require("../../channels/plugins/conversation-bindings.js");
const index_js_1 = require("../../channels/plugins/index.js");
const thread_bindings_messages_js_1 = require("../../channels/thread-bindings-messages.js");
const parse_duration_js_1 = require("../../cli/parse-duration.js");
const commands_flags_js_1 = require("../../config/commands.flags.js");
const globals_js_1 = require("../../globals.js");
const session_binding_service_js_1 = require("../../infra/outbound/session-binding-service.js");
const restart_js_1 = require("../../infra/restart.js");
const session_cost_usage_js_1 = require("../../infra/session-cost-usage.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const usage_format_js_1 = require("../../utils/usage-format.js");
const group_activation_js_1 = require("../group-activation.js");
const send_policy_js_1 = require("../send-policy.js");
const thinking_js_1 = require("../thinking.js");
const channel_context_js_1 = require("./channel-context.js");
const command_gates_js_1 = require("./command-gates.js");
const commands_session_abort_js_1 = require("./commands-session-abort.js");
Object.defineProperty(exports, "handleAbortTrigger", { enumerable: true, get: function () { return commands_session_abort_js_1.handleAbortTrigger; } });
Object.defineProperty(exports, "handleStopCommand", { enumerable: true, get: function () { return commands_session_abort_js_1.handleStopCommand; } });
const commands_session_store_js_1 = require("./commands-session-store.js");
const conversation_binding_input_js_1 = require("./conversation-binding-input.js");
const SESSION_COMMAND_PREFIX = "/session";
const SESSION_DURATION_OFF_VALUES = new Set(["off", "disable", "disabled", "none", "0"]);
const SESSION_ACTION_IDLE = "idle";
const SESSION_ACTION_MAX_AGE = "max-age";
function resolveSessionCommandUsage() {
    return "Usage: /session idle <duration|off> | /session max-age <duration|off> (example: /session idle 24h)";
}
function parseSessionDurationMs(raw) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!normalized) {
        throw new Error("missing duration");
    }
    if (SESSION_DURATION_OFF_VALUES.has(normalized)) {
        return 0;
    }
    if (/^\d+(?:\.\d+)?$/.test(normalized)) {
        const hours = Number(normalized);
        if (!Number.isFinite(hours) || hours < 0) {
            throw new Error("invalid duration");
        }
        return Math.round(hours * 60 * 60 * 1000);
    }
    return (0, parse_duration_js_1.parseDurationMs)(normalized, { defaultUnit: "h" });
}
function formatSessionExpiry(expiresAt) {
    return new Date(expiresAt).toISOString();
}
function resolveSessionBindingDurationMs(binding, key, fallbackMs) {
    const raw = binding.metadata?.[key];
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
        return fallbackMs;
    }
    return Math.max(0, Math.floor(raw));
}
function resolveSessionBindingLastActivityAt(binding) {
    const raw = binding.metadata?.lastActivityAt;
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
        return binding.boundAt;
    }
    return Math.max(Math.floor(raw), binding.boundAt);
}
function resolveSessionBindingBoundBy(binding) {
    const raw = binding.metadata?.boundBy;
    return (0, string_coerce_js_1.normalizeOptionalString)(raw) ?? "";
}
function isSessionBindingRecord(binding) {
    return "bindingId" in binding;
}
function resolveUpdatedLifecycleDurationMs(binding, key) {
    if (!isSessionBindingRecord(binding)) {
        const raw = binding[key];
        if (typeof raw === "number" && Number.isFinite(raw)) {
            return Math.max(0, Math.floor(raw));
        }
    }
    if (!isSessionBindingRecord(binding)) {
        return undefined;
    }
    const raw = binding.metadata?.[key];
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
        return undefined;
    }
    return Math.max(0, Math.floor(raw));
}
function toUpdatedLifecycleBinding(binding) {
    const lastActivityAt = isSessionBindingRecord(binding)
        ? resolveSessionBindingLastActivityAt(binding)
        : Math.max(Math.floor(binding.lastActivityAt), binding.boundAt);
    return {
        boundAt: binding.boundAt,
        lastActivityAt,
        idleTimeoutMs: resolveUpdatedLifecycleDurationMs(binding, "idleTimeoutMs"),
        maxAgeMs: resolveUpdatedLifecycleDurationMs(binding, "maxAgeMs"),
    };
}
function resolveUpdatedBindingExpiry(params) {
    const expiries = params.bindings
        .map((binding) => {
        if (params.action === SESSION_ACTION_IDLE) {
            const idleTimeoutMs = typeof binding.idleTimeoutMs === "number" && Number.isFinite(binding.idleTimeoutMs)
                ? Math.max(0, Math.floor(binding.idleTimeoutMs))
                : 0;
            if (idleTimeoutMs <= 0) {
                return undefined;
            }
            return Math.max(binding.lastActivityAt, binding.boundAt) + idleTimeoutMs;
        }
        const maxAgeMs = typeof binding.maxAgeMs === "number" && Number.isFinite(binding.maxAgeMs)
            ? Math.max(0, Math.floor(binding.maxAgeMs))
            : 0;
        if (maxAgeMs <= 0) {
            return undefined;
        }
        return binding.boundAt + maxAgeMs;
    })
        .filter((expiresAt) => typeof expiresAt === "number");
    if (expiries.length === 0) {
        return undefined;
    }
    return Math.min(...expiries);
}
const handleActivationCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const activationCommand = (0, group_activation_js_1.parseActivationCommand)(params.command.commandBodyNormalized);
    if (!activationCommand.hasCommand) {
        return null;
    }
    if (!params.isGroup) {
        return {
            shouldContinue: false,
            reply: { text: "⚙️ Group activation only applies to group chats." },
        };
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /activation from unauthorized sender in group: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    if (!activationCommand.mode) {
        return {
            shouldContinue: false,
            reply: { text: "⚙️ Usage: /activation mention|always" },
        };
    }
    if (params.sessionEntry && params.sessionStore && params.sessionKey) {
        params.sessionEntry.groupActivation = activationCommand.mode;
        params.sessionEntry.groupActivationNeedsSystemIntro = true;
        await (0, commands_session_store_js_1.persistSessionEntry)(params);
    }
    return {
        shouldContinue: false,
        reply: {
            text: `⚙️ Group activation set to ${activationCommand.mode}.`,
        },
    };
};
exports.handleActivationCommand = handleActivationCommand;
const handleSendPolicyCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const sendPolicyCommand = (0, send_policy_js_1.parseSendPolicyCommand)(params.command.commandBodyNormalized);
    if (!sendPolicyCommand.hasCommand) {
        return null;
    }
    const unauthorizedResult = (0, command_gates_js_1.rejectUnauthorizedCommand)(params, "/send");
    if (unauthorizedResult) {
        return unauthorizedResult;
    }
    const nonOwnerResult = (0, command_gates_js_1.rejectNonOwnerCommand)(params, "/send");
    if (nonOwnerResult) {
        return nonOwnerResult;
    }
    if (!sendPolicyCommand.mode) {
        return {
            shouldContinue: false,
            reply: { text: "⚙️ Usage: /send on|off|inherit" },
        };
    }
    if (params.sessionEntry && params.sessionStore && params.sessionKey) {
        if (sendPolicyCommand.mode === "inherit") {
            delete params.sessionEntry.sendPolicy;
        }
        else {
            params.sessionEntry.sendPolicy = sendPolicyCommand.mode;
        }
        await (0, commands_session_store_js_1.persistSessionEntry)(params);
    }
    const label = sendPolicyCommand.mode === "inherit"
        ? "inherit"
        : sendPolicyCommand.mode === "allow"
            ? "on"
            : "off";
    return {
        shouldContinue: false,
        reply: { text: `⚙️ Send policy set to ${label}.` },
    };
};
exports.handleSendPolicyCommand = handleSendPolicyCommand;
const handleUsageCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const normalized = params.command.commandBodyNormalized;
    if (normalized !== "/usage" && !normalized.startsWith("/usage ")) {
        return null;
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /usage from unauthorized sender: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    const rawArgs = normalized === "/usage" ? "" : normalized.slice("/usage".length).trim();
    const requested = rawArgs ? (0, thinking_js_1.normalizeUsageDisplay)(rawArgs) : undefined;
    if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(rawArgs).startsWith("cost")) {
        const targetSessionEntry = params.sessionStore?.[params.sessionKey] ?? params.sessionEntry;
        const sessionAgentId = params.sessionKey
            ? (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey: params.sessionKey, config: params.cfg })
            : params.agentId;
        const sessionSummary = await (0, session_cost_usage_js_1.loadSessionCostSummary)({
            sessionId: targetSessionEntry?.sessionId,
            sessionEntry: targetSessionEntry,
            sessionFile: targetSessionEntry?.sessionFile,
            config: params.cfg,
            agentId: sessionAgentId,
        });
        const summary = await (0, session_cost_usage_js_1.loadCostUsageSummary)({ days: 30, config: params.cfg });
        const sessionCost = (0, usage_format_js_1.formatUsd)(sessionSummary?.totalCost);
        const sessionTokens = sessionSummary?.totalTokens
            ? (0, usage_format_js_1.formatTokenCount)(sessionSummary.totalTokens)
            : undefined;
        const sessionMissing = sessionSummary?.missingCostEntries ?? 0;
        const sessionSuffix = sessionMissing > 0 ? " (partial)" : "";
        const sessionLine = sessionCost || sessionTokens
            ? `Session ${sessionCost ?? "n/a"}${sessionSuffix}${sessionTokens ? ` · ${sessionTokens} tokens` : ""}`
            : "Session n/a";
        const todayKey = new Date().toLocaleDateString("en-CA");
        const todayEntry = summary.daily.find((entry) => entry.date === todayKey);
        const todayCost = (0, usage_format_js_1.formatUsd)(todayEntry?.totalCost);
        const todayMissing = todayEntry?.missingCostEntries ?? 0;
        const todaySuffix = todayMissing > 0 ? " (partial)" : "";
        const todayLine = `Today ${todayCost ?? "n/a"}${todaySuffix}`;
        const last30Cost = (0, usage_format_js_1.formatUsd)(summary.totals.totalCost);
        const last30Missing = summary.totals.missingCostEntries;
        const last30Suffix = last30Missing > 0 ? " (partial)" : "";
        const last30Line = `Last 30d ${last30Cost ?? "n/a"}${last30Suffix}`;
        return {
            shouldContinue: false,
            reply: { text: `💸 Usage cost\n${sessionLine}\n${todayLine}\n${last30Line}` },
        };
    }
    if (rawArgs && !requested) {
        return {
            shouldContinue: false,
            reply: { text: "⚙️ Usage: /usage off|tokens|full|cost" },
        };
    }
    const targetSessionEntry = params.sessionStore?.[params.sessionKey] ?? params.sessionEntry;
    const currentRaw = targetSessionEntry?.responseUsage;
    const current = (0, thinking_js_1.resolveResponseUsageMode)(currentRaw);
    const next = requested ?? (current === "off" ? "tokens" : current === "tokens" ? "full" : "off");
    if (targetSessionEntry && params.sessionStore && params.sessionKey) {
        if (next === "off") {
            delete targetSessionEntry.responseUsage;
        }
        else {
            targetSessionEntry.responseUsage = next;
        }
        params.sessionStore[params.sessionKey] = targetSessionEntry;
        await (0, commands_session_store_js_1.persistSessionEntry)({ ...params, sessionEntry: targetSessionEntry });
    }
    return {
        shouldContinue: false,
        reply: {
            text: `⚙️ Usage footer: ${next}.`,
        },
    };
};
exports.handleUsageCommand = handleUsageCommand;
const handleFastCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const normalized = params.command.commandBodyNormalized;
    if (normalized !== "/fast" && !normalized.startsWith("/fast ")) {
        return null;
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /fast from unauthorized sender: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    const rawArgs = normalized === "/fast" ? "" : normalized.slice("/fast".length).trim();
    const rawMode = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(rawArgs);
    if (!rawMode || rawMode === "status") {
        const targetSessionEntry = params.sessionStore?.[params.sessionKey] ?? params.sessionEntry;
        const sessionAgentId = params.sessionKey
            ? (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey: params.sessionKey, config: params.cfg })
            : params.agentId;
        const state = (0, fast_mode_js_1.resolveFastModeState)({
            cfg: params.cfg,
            provider: params.provider,
            model: params.model,
            agentId: sessionAgentId,
            sessionEntry: targetSessionEntry,
        });
        const suffix = state.source === "agent"
            ? " (agent)"
            : state.source === "config"
                ? " (config)"
                : state.source === "default"
                    ? " (default)"
                    : "";
        return {
            shouldContinue: false,
            reply: { text: `⚙️ Current fast mode: ${state.enabled ? "on" : "off"}${suffix}.` },
        };
    }
    const nextMode = (0, thinking_js_1.normalizeFastMode)(rawMode);
    if (nextMode === undefined) {
        return {
            shouldContinue: false,
            reply: { text: "⚙️ Usage: /fast status|on|off" },
        };
    }
    if (params.sessionEntry && params.sessionStore && params.sessionKey) {
        params.sessionEntry.fastMode = nextMode;
        await (0, commands_session_store_js_1.persistSessionEntry)(params);
    }
    return {
        shouldContinue: false,
        reply: { text: `⚙️ Fast mode ${nextMode ? "enabled" : "disabled"}.` },
    };
};
exports.handleFastCommand = handleFastCommand;
const handleSessionCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const normalized = params.command.commandBodyNormalized;
    if (!/^\/session(?:\s|$)/.test(normalized)) {
        return null;
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /session from unauthorized sender: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    const rest = normalized.slice(SESSION_COMMAND_PREFIX.length).trim();
    const tokens = rest.split(/\s+/).filter(Boolean);
    const action = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(tokens[0]);
    if (action !== SESSION_ACTION_IDLE && action !== SESSION_ACTION_MAX_AGE) {
        return {
            shouldContinue: false,
            reply: { text: resolveSessionCommandUsage() },
        };
    }
    const channelId = params.command.channelId ??
        (0, index_js_1.normalizeChannelId)((0, channel_context_js_1.resolveCommandSurfaceChannel)(params)) ??
        undefined;
    const commandConversationBindings = channelId
        ? (0, index_js_1.getChannelPlugin)(channelId)?.conversationBindings
        : undefined;
    const commandSupportsCurrentConversationBinding = Boolean(commandConversationBindings?.supportsCurrentConversationBinding);
    const commandSupportsLifecycleUpdate = action === SESSION_ACTION_IDLE
        ? typeof commandConversationBindings?.setIdleTimeoutBySessionKey === "function"
        : typeof commandConversationBindings?.setMaxAgeBySessionKey === "function";
    const bindingContext = (0, conversation_binding_input_js_1.resolveConversationBindingContextFromAcpCommand)(params);
    if (!bindingContext) {
        if (!channelId ||
            !commandSupportsCurrentConversationBinding ||
            !commandSupportsLifecycleUpdate) {
            return {
                shouldContinue: false,
                reply: {
                    text: "⚠️ /session idle and /session max-age are currently available only on channels that support focused conversation bindings.",
                },
            };
        }
        return {
            shouldContinue: false,
            reply: {
                text: "⚠️ /session idle and /session max-age must be run inside a focused conversation.",
            },
        };
    }
    const resolvedChannelId = bindingContext.channel || channelId;
    const conversationBindings = resolvedChannelId
        ? (0, index_js_1.getChannelPlugin)(resolvedChannelId)?.conversationBindings
        : undefined;
    const supportsCurrentConversationBinding = Boolean(conversationBindings?.supportsCurrentConversationBinding);
    const supportsLifecycleUpdate = action === SESSION_ACTION_IDLE
        ? typeof conversationBindings?.setIdleTimeoutBySessionKey === "function"
        : typeof conversationBindings?.setMaxAgeBySessionKey === "function";
    if (!resolvedChannelId || !supportsCurrentConversationBinding || !supportsLifecycleUpdate) {
        return {
            shouldContinue: false,
            reply: {
                text: "⚠️ /session idle and /session max-age are currently available only on channels that support focused conversation bindings.",
            },
        };
    }
    const sessionBindingService = (0, session_binding_service_js_1.getSessionBindingService)();
    const activeBinding = sessionBindingService.resolveByConversation(bindingContext);
    if (!activeBinding) {
        return {
            shouldContinue: false,
            reply: { text: "ℹ️ This conversation is not currently focused." },
        };
    }
    const idleTimeoutMs = resolveSessionBindingDurationMs(activeBinding, "idleTimeoutMs", 24 * 60 * 60 * 1000);
    const idleExpiresAt = idleTimeoutMs > 0
        ? resolveSessionBindingLastActivityAt(activeBinding) + idleTimeoutMs
        : undefined;
    const maxAgeMs = resolveSessionBindingDurationMs(activeBinding, "maxAgeMs", 0);
    const maxAgeExpiresAt = maxAgeMs > 0 ? activeBinding.boundAt + maxAgeMs : undefined;
    const durationArgRaw = tokens.slice(1).join("");
    if (!durationArgRaw) {
        if (action === SESSION_ACTION_IDLE) {
            if (typeof idleExpiresAt === "number" &&
                Number.isFinite(idleExpiresAt) &&
                idleExpiresAt > Date.now()) {
                return {
                    shouldContinue: false,
                    reply: {
                        text: `ℹ️ Idle timeout active (${(0, thread_bindings_messages_js_1.formatThreadBindingDurationLabel)(idleTimeoutMs)}, next auto-unfocus at ${formatSessionExpiry(idleExpiresAt)}).`,
                    },
                };
            }
            return {
                shouldContinue: false,
                reply: { text: "ℹ️ Idle timeout is currently disabled for this focused session." },
            };
        }
        if (typeof maxAgeExpiresAt === "number" &&
            Number.isFinite(maxAgeExpiresAt) &&
            maxAgeExpiresAt > Date.now()) {
            return {
                shouldContinue: false,
                reply: {
                    text: `ℹ️ Max age active (${(0, thread_bindings_messages_js_1.formatThreadBindingDurationLabel)(maxAgeMs)}, hard auto-unfocus at ${formatSessionExpiry(maxAgeExpiresAt)}).`,
                },
            };
        }
        return {
            shouldContinue: false,
            reply: { text: "ℹ️ Max age is currently disabled for this focused session." },
        };
    }
    const senderId = (0, string_coerce_js_1.normalizeOptionalString)(params.command.senderId) ?? "";
    const boundBy = resolveSessionBindingBoundBy(activeBinding);
    if (boundBy && boundBy !== "system" && senderId && senderId !== boundBy) {
        return {
            shouldContinue: false,
            reply: {
                text: `⚠️ Only ${boundBy} can update session lifecycle settings for this conversation.`,
            },
        };
    }
    let durationMs;
    try {
        durationMs = parseSessionDurationMs(durationArgRaw);
    }
    catch {
        return {
            shouldContinue: false,
            reply: { text: resolveSessionCommandUsage() },
        };
    }
    const updatedBindings = action === SESSION_ACTION_IDLE
        ? (0, conversation_bindings_js_1.setChannelConversationBindingIdleTimeoutBySessionKey)({
            channelId: bindingContext.channel,
            targetSessionKey: activeBinding.targetSessionKey,
            accountId: bindingContext.accountId,
            idleTimeoutMs: durationMs,
        })
        : (0, conversation_bindings_js_1.setChannelConversationBindingMaxAgeBySessionKey)({
            channelId: bindingContext.channel,
            targetSessionKey: activeBinding.targetSessionKey,
            accountId: bindingContext.accountId,
            maxAgeMs: durationMs,
        });
    if (updatedBindings.length === 0) {
        return {
            shouldContinue: false,
            reply: {
                text: action === SESSION_ACTION_IDLE
                    ? "⚠️ Failed to update idle timeout for the current binding."
                    : "⚠️ Failed to update max age for the current binding.",
            },
        };
    }
    if (durationMs <= 0) {
        return {
            shouldContinue: false,
            reply: {
                text: action === SESSION_ACTION_IDLE
                    ? `✅ Idle timeout disabled for ${updatedBindings.length} binding${updatedBindings.length === 1 ? "" : "s"}.`
                    : `✅ Max age disabled for ${updatedBindings.length} binding${updatedBindings.length === 1 ? "" : "s"}.`,
            },
        };
    }
    const nextExpiry = resolveUpdatedBindingExpiry({
        action,
        bindings: updatedBindings.map((binding) => toUpdatedLifecycleBinding(binding)),
    });
    const expiryLabel = typeof nextExpiry === "number" && Number.isFinite(nextExpiry)
        ? formatSessionExpiry(nextExpiry)
        : "n/a";
    return {
        shouldContinue: false,
        reply: {
            text: action === SESSION_ACTION_IDLE
                ? `✅ Idle timeout set to ${(0, thread_bindings_messages_js_1.formatThreadBindingDurationLabel)(durationMs)} for ${updatedBindings.length} binding${updatedBindings.length === 1 ? "" : "s"} (next auto-unfocus at ${expiryLabel}).`
                : `✅ Max age set to ${(0, thread_bindings_messages_js_1.formatThreadBindingDurationLabel)(durationMs)} for ${updatedBindings.length} binding${updatedBindings.length === 1 ? "" : "s"} (hard auto-unfocus at ${expiryLabel}).`,
        },
    };
};
exports.handleSessionCommand = handleSessionCommand;
const handleRestartCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    if (params.command.commandBodyNormalized !== "/restart") {
        return null;
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /restart from unauthorized sender: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    if (!(0, commands_flags_js_1.isRestartEnabled)(params.cfg)) {
        return {
            shouldContinue: false,
            reply: {
                text: "⚠️ /restart is disabled (commands.restart=false).",
            },
        };
    }
    const hasSigusr1Listener = process.listenerCount("SIGUSR1") > 0;
    if (hasSigusr1Listener) {
        (0, restart_js_1.scheduleGatewaySigusr1Restart)({ reason: "/restart" });
        return {
            shouldContinue: false,
            reply: {
                text: "⚙️ Restarting OpenClaw in-process (SIGUSR1); back in a few seconds.",
            },
        };
    }
    const restartMethod = (0, restart_js_1.triggerOpenClawRestart)();
    if (!restartMethod.ok) {
        const detail = restartMethod.detail ? ` Details: ${restartMethod.detail}` : "";
        return {
            shouldContinue: false,
            reply: {
                text: `⚠️ Restart failed (${restartMethod.method}).${detail}`,
            },
        };
    }
    return {
        shouldContinue: false,
        reply: {
            text: `⚙️ Restarting OpenClaw via ${restartMethod.method}; give me a few seconds to come back online.`,
        },
    };
};
exports.handleRestartCommand = handleRestartCommand;
