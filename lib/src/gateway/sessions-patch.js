"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applySessionsPatchToStore = applySessionsPatchToStore;
const node_crypto_1 = require("node:crypto");
const agent_scope_js_1 = require("../agents/agent-scope.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const group_activation_js_1 = require("../auto-reply/group-activation.js");
const thinking_js_1 = require("../auto-reply/thinking.js");
const exec_approvals_js_1 = require("../infra/exec-approvals.js");
const session_key_js_1 = require("../routing/session-key.js");
const level_overrides_js_1 = require("../sessions/level-overrides.js");
const model_overrides_js_1 = require("../sessions/model-overrides.js");
const send_policy_js_1 = require("../sessions/send-policy.js");
const session_label_js_1 = require("../sessions/session-label.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const index_js_1 = require("./protocol/index.js");
function invalid(message) {
    return { ok: false, error: (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, message) };
}
function normalizeExecSecurity(raw) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (normalized === "deny" || normalized === "allowlist" || normalized === "full") {
        return normalized;
    }
    return undefined;
}
function normalizeExecAsk(raw) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (normalized === "off" || normalized === "on-miss" || normalized === "always") {
        return normalized;
    }
    return undefined;
}
function supportsSpawnLineage(storeKey) {
    return (0, session_key_js_1.isSubagentSessionKey)(storeKey) || (0, session_key_js_1.isAcpSessionKey)(storeKey);
}
function normalizeSubagentRole(raw) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (normalized === "orchestrator" || normalized === "leaf") {
        return normalized;
    }
    return undefined;
}
function normalizeSubagentControlScope(raw) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (normalized === "children" || normalized === "none") {
        return normalized;
    }
    return undefined;
}
async function applySessionsPatchToStore(params) {
    const { cfg, store, storeKey, patch } = params;
    const now = Date.now();
    const parsedAgent = (0, session_key_js_1.parseAgentSessionKey)(storeKey);
    const sessionAgentId = (0, session_key_js_1.normalizeAgentId)(parsedAgent?.agentId ?? (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const resolvedDefault = (0, model_selection_js_1.resolveDefaultModelForAgent)({ cfg, agentId: sessionAgentId });
    const subagentModelHint = (0, session_key_js_1.isSubagentSessionKey)(storeKey)
        ? (0, model_selection_js_1.resolveSubagentConfiguredModelSelection)({ cfg, agentId: sessionAgentId })
        : undefined;
    const existing = store[storeKey];
    const next = existing
        ? {
            ...existing,
            updatedAt: Math.max(existing.updatedAt ?? 0, now),
        }
        : { sessionId: (0, node_crypto_1.randomUUID)(), updatedAt: now };
    if ("spawnedBy" in patch) {
        const raw = patch.spawnedBy;
        if (raw === null) {
            if (existing?.spawnedBy) {
                return invalid("spawnedBy cannot be cleared once set");
            }
        }
        else if (raw !== undefined) {
            const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(raw) ?? "";
            if (!trimmed) {
                return invalid("invalid spawnedBy: empty");
            }
            if (!supportsSpawnLineage(storeKey)) {
                return invalid("spawnedBy is only supported for subagent:* or acp:* sessions");
            }
            if (existing?.spawnedBy && existing.spawnedBy !== trimmed) {
                return invalid("spawnedBy cannot be changed once set");
            }
            next.spawnedBy = trimmed;
        }
    }
    if ("spawnedWorkspaceDir" in patch) {
        const raw = patch.spawnedWorkspaceDir;
        if (raw === null) {
            if (existing?.spawnedWorkspaceDir) {
                return invalid("spawnedWorkspaceDir cannot be cleared once set");
            }
        }
        else if (raw !== undefined) {
            if (!supportsSpawnLineage(storeKey)) {
                return invalid("spawnedWorkspaceDir is only supported for subagent:* or acp:* sessions");
            }
            const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(raw) ?? "";
            if (!trimmed) {
                return invalid("invalid spawnedWorkspaceDir: empty");
            }
            if (existing?.spawnedWorkspaceDir && existing.spawnedWorkspaceDir !== trimmed) {
                return invalid("spawnedWorkspaceDir cannot be changed once set");
            }
            next.spawnedWorkspaceDir = trimmed;
        }
    }
    if ("spawnDepth" in patch) {
        const raw = patch.spawnDepth;
        if (raw === null) {
            if (typeof existing?.spawnDepth === "number") {
                return invalid("spawnDepth cannot be cleared once set");
            }
        }
        else if (raw !== undefined) {
            if (!supportsSpawnLineage(storeKey)) {
                return invalid("spawnDepth is only supported for subagent:* or acp:* sessions");
            }
            const numeric = raw;
            if (!Number.isInteger(numeric) || numeric < 0) {
                return invalid("invalid spawnDepth (use an integer >= 0)");
            }
            const normalized = numeric;
            if (typeof existing?.spawnDepth === "number" && existing.spawnDepth !== normalized) {
                return invalid("spawnDepth cannot be changed once set");
            }
            next.spawnDepth = normalized;
        }
    }
    if ("subagentRole" in patch) {
        const raw = patch.subagentRole;
        if (raw === null) {
            if (existing?.subagentRole) {
                return invalid("subagentRole cannot be cleared once set");
            }
        }
        else if (raw !== undefined) {
            if (!supportsSpawnLineage(storeKey)) {
                return invalid("subagentRole is only supported for subagent:* or acp:* sessions");
            }
            const normalized = normalizeSubagentRole(raw);
            if (!normalized) {
                return invalid('invalid subagentRole (use "orchestrator" or "leaf")');
            }
            if (existing?.subagentRole && existing.subagentRole !== normalized) {
                return invalid("subagentRole cannot be changed once set");
            }
            next.subagentRole = normalized;
        }
    }
    if ("subagentControlScope" in patch) {
        const raw = patch.subagentControlScope;
        if (raw === null) {
            if (existing?.subagentControlScope) {
                return invalid("subagentControlScope cannot be cleared once set");
            }
        }
        else if (raw !== undefined) {
            if (!supportsSpawnLineage(storeKey)) {
                return invalid("subagentControlScope is only supported for subagent:* or acp:* sessions");
            }
            const normalized = normalizeSubagentControlScope(raw);
            if (!normalized) {
                return invalid('invalid subagentControlScope (use "children" or "none")');
            }
            if (existing?.subagentControlScope && existing.subagentControlScope !== normalized) {
                return invalid("subagentControlScope cannot be changed once set");
            }
            next.subagentControlScope = normalized;
        }
    }
    if ("label" in patch) {
        const raw = patch.label;
        if (raw === null) {
            delete next.label;
        }
        else if (raw !== undefined) {
            const parsed = (0, session_label_js_1.parseSessionLabel)(raw);
            if (!parsed.ok) {
                return invalid(parsed.error);
            }
            for (const [key, entry] of Object.entries(store)) {
                if (key === storeKey) {
                    continue;
                }
                if (entry?.label === parsed.label) {
                    return invalid(`label already in use: ${parsed.label}`);
                }
            }
            next.label = parsed.label;
        }
    }
    if ("thinkingLevel" in patch) {
        const raw = patch.thinkingLevel;
        if (raw === null) {
            // Clear the override and fall back to model default
            delete next.thinkingLevel;
        }
        else if (raw !== undefined) {
            const normalized = (0, thinking_js_1.normalizeThinkLevel)(raw);
            if (!normalized) {
                const hintProvider = (0, string_coerce_js_1.normalizeOptionalString)(existing?.providerOverride) || resolvedDefault.provider;
                const hintModel = (0, string_coerce_js_1.normalizeOptionalString)(existing?.modelOverride) || resolvedDefault.model;
                return invalid(`invalid thinkingLevel (use ${(0, thinking_js_1.formatThinkingLevels)(hintProvider, hintModel, "|")})`);
            }
            next.thinkingLevel = normalized;
        }
    }
    if ("fastMode" in patch) {
        const raw = patch.fastMode;
        if (raw === null) {
            delete next.fastMode;
        }
        else if (raw !== undefined) {
            const normalized = (0, thinking_js_1.normalizeFastMode)(raw);
            if (normalized === undefined) {
                return invalid("invalid fastMode (use true or false)");
            }
            next.fastMode = normalized;
        }
    }
    if ("verboseLevel" in patch) {
        const raw = patch.verboseLevel;
        const parsed = (0, level_overrides_js_1.parseVerboseOverride)(raw);
        if (!parsed.ok) {
            return invalid(parsed.error);
        }
        (0, level_overrides_js_1.applyVerboseOverride)(next, parsed.value);
    }
    if ("traceLevel" in patch) {
        const raw = patch.traceLevel;
        const parsed = (0, level_overrides_js_1.parseTraceOverride)(raw);
        if (!parsed.ok) {
            return invalid(parsed.error);
        }
        (0, level_overrides_js_1.applyTraceOverride)(next, parsed.value);
    }
    if ("reasoningLevel" in patch) {
        const raw = patch.reasoningLevel;
        if (raw === null) {
            delete next.reasoningLevel;
        }
        else if (raw !== undefined) {
            const normalized = (0, thinking_js_1.normalizeReasoningLevel)(raw);
            if (!normalized) {
                return invalid('invalid reasoningLevel (use "on"|"off"|"stream")');
            }
            // Persist "off" explicitly so that resolveDefaultReasoningLevel()
            // does not re-enable reasoning for capable models (#24406).
            next.reasoningLevel = normalized;
        }
    }
    if ("responseUsage" in patch) {
        const raw = patch.responseUsage;
        if (raw === null) {
            delete next.responseUsage;
        }
        else if (raw !== undefined) {
            const normalized = (0, thinking_js_1.normalizeUsageDisplay)(raw);
            if (!normalized) {
                return invalid('invalid responseUsage (use "off"|"tokens"|"full")');
            }
            if (normalized === "off") {
                delete next.responseUsage;
            }
            else {
                next.responseUsage = normalized;
            }
        }
    }
    if ("elevatedLevel" in patch) {
        const raw = patch.elevatedLevel;
        if (raw === null) {
            delete next.elevatedLevel;
        }
        else if (raw !== undefined) {
            const normalized = (0, thinking_js_1.normalizeElevatedLevel)(raw);
            if (!normalized) {
                return invalid('invalid elevatedLevel (use "on"|"off"|"ask"|"full")');
            }
            // Persist "off" explicitly so patches can override defaults.
            next.elevatedLevel = normalized;
        }
    }
    if ("execHost" in patch) {
        const raw = patch.execHost;
        if (raw === null) {
            delete next.execHost;
        }
        else if (raw !== undefined) {
            const normalized = (0, exec_approvals_js_1.normalizeExecTarget)(raw) ?? undefined;
            if (!normalized) {
                return invalid('invalid execHost (use "auto"|"sandbox"|"gateway"|"node")');
            }
            next.execHost = normalized;
        }
    }
    if ("execSecurity" in patch) {
        const raw = patch.execSecurity;
        if (raw === null) {
            delete next.execSecurity;
        }
        else if (raw !== undefined) {
            const normalized = normalizeExecSecurity(raw);
            if (!normalized) {
                return invalid('invalid execSecurity (use "deny"|"allowlist"|"full")');
            }
            next.execSecurity = normalized;
        }
    }
    if ("execAsk" in patch) {
        const raw = patch.execAsk;
        if (raw === null) {
            delete next.execAsk;
        }
        else if (raw !== undefined) {
            const normalized = normalizeExecAsk(raw);
            if (!normalized) {
                return invalid('invalid execAsk (use "off"|"on-miss"|"always")');
            }
            next.execAsk = normalized;
        }
    }
    if ("execNode" in patch) {
        const raw = patch.execNode;
        if (raw === null) {
            delete next.execNode;
        }
        else if (raw !== undefined) {
            const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(raw) ?? "";
            if (!trimmed) {
                return invalid("invalid execNode: empty");
            }
            next.execNode = trimmed;
        }
    }
    if ("model" in patch) {
        const raw = patch.model;
        if (raw === null) {
            (0, model_overrides_js_1.applyModelOverrideToSessionEntry)({
                entry: next,
                selection: {
                    provider: resolvedDefault.provider,
                    model: resolvedDefault.model,
                    isDefault: true,
                },
                markLiveSwitchPending: true,
            });
        }
        else if (raw !== undefined) {
            const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(raw) ?? "";
            if (!trimmed) {
                return invalid("invalid model: empty");
            }
            if (!params.loadGatewayModelCatalog) {
                return {
                    ok: false,
                    error: (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, "model catalog unavailable"),
                };
            }
            const catalog = await params.loadGatewayModelCatalog();
            const resolved = (0, model_selection_js_1.resolveAllowedModelRef)({
                cfg,
                catalog,
                raw: trimmed,
                defaultProvider: resolvedDefault.provider,
                defaultModel: subagentModelHint ?? resolvedDefault.model,
            });
            if ("error" in resolved) {
                return invalid(resolved.error);
            }
            const isDefault = resolved.ref.provider === resolvedDefault.provider &&
                resolved.ref.model === resolvedDefault.model;
            (0, model_overrides_js_1.applyModelOverrideToSessionEntry)({
                entry: next,
                selection: {
                    provider: resolved.ref.provider,
                    model: resolved.ref.model,
                    isDefault,
                },
                markLiveSwitchPending: true,
            });
        }
    }
    if (next.thinkingLevel === "xhigh") {
        const effectiveProvider = next.providerOverride ?? resolvedDefault.provider;
        const effectiveModel = next.modelOverride ?? resolvedDefault.model;
        if (!(0, thinking_js_1.supportsXHighThinking)(effectiveProvider, effectiveModel)) {
            if ("thinkingLevel" in patch) {
                return invalid(`thinkingLevel "xhigh" is only supported for ${(0, thinking_js_1.formatXHighModelHint)()}`);
            }
            next.thinkingLevel = "high";
        }
    }
    if ("sendPolicy" in patch) {
        const raw = patch.sendPolicy;
        if (raw === null) {
            delete next.sendPolicy;
        }
        else if (raw !== undefined) {
            const normalized = (0, send_policy_js_1.normalizeSendPolicy)(raw);
            if (!normalized) {
                return invalid('invalid sendPolicy (use "allow"|"deny")');
            }
            next.sendPolicy = normalized;
        }
    }
    if ("groupActivation" in patch) {
        const raw = patch.groupActivation;
        if (raw === null) {
            delete next.groupActivation;
        }
        else if (raw !== undefined) {
            const normalized = (0, group_activation_js_1.normalizeGroupActivation)(raw);
            if (!normalized) {
                return invalid('invalid groupActivation (use "mention"|"always")');
            }
            next.groupActivation = normalized;
        }
    }
    store[storeKey] = next;
    return { ok: true, entry: next };
}
