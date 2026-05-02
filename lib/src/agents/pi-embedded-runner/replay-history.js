"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizeSessionHistory = sanitizeSessionHistory;
exports.validateReplayTurns = validateReplayTurns;
const provider_runtime_js_1 = require("../../plugins/provider-runtime.js");
const input_provenance_js_1 = require("../../sessions/input-provenance.js");
const image_sanitization_js_1 = require("../image-sanitization.js");
const pi_embedded_helpers_js_1 = require("../pi-embedded-helpers.js");
const session_transcript_repair_js_1 = require("../session-transcript-repair.js");
const tool_call_id_js_1 = require("../tool-call-id.js");
const transcript_policy_js_1 = require("../transcript-policy.js");
const usage_js_1 = require("../usage.js");
const thinking_js_1 = require("./thinking.js");
const INTER_SESSION_PREFIX_BASE = "[Inter-session message]";
const MODEL_SNAPSHOT_CUSTOM_TYPE = "model-snapshot";
function buildInterSessionPrefix(message) {
    const provenance = (0, input_provenance_js_1.normalizeInputProvenance)(message.provenance);
    if (!provenance) {
        return INTER_SESSION_PREFIX_BASE;
    }
    const details = [
        provenance.sourceSessionKey ? `sourceSession=${provenance.sourceSessionKey}` : undefined,
        provenance.sourceChannel ? `sourceChannel=${provenance.sourceChannel}` : undefined,
        provenance.sourceTool ? `sourceTool=${provenance.sourceTool}` : undefined,
    ].filter(Boolean);
    if (details.length === 0) {
        return INTER_SESSION_PREFIX_BASE;
    }
    return `${INTER_SESSION_PREFIX_BASE} ${details.join(" ")}`;
}
function annotateInterSessionUserMessages(messages) {
    let touched = false;
    const out = [];
    for (const msg of messages) {
        if (!(0, input_provenance_js_1.hasInterSessionUserProvenance)(msg)) {
            out.push(msg);
            continue;
        }
        const prefix = buildInterSessionPrefix(msg);
        const user = msg;
        if (typeof user.content === "string") {
            if (user.content.startsWith(prefix)) {
                out.push(msg);
                continue;
            }
            touched = true;
            out.push({
                ...msg,
                content: `${prefix}\n${user.content}`,
            });
            continue;
        }
        if (!Array.isArray(user.content)) {
            out.push(msg);
            continue;
        }
        const textIndex = user.content.findIndex((block) => block &&
            typeof block === "object" &&
            block.type === "text" &&
            typeof block.text === "string");
        if (textIndex >= 0) {
            const existing = user.content[textIndex];
            if (existing.text.startsWith(prefix)) {
                out.push(msg);
                continue;
            }
            const nextContent = [...user.content];
            nextContent[textIndex] = {
                ...existing,
                text: `${prefix}\n${existing.text}`,
            };
            touched = true;
            out.push({
                ...msg,
                content: nextContent,
            });
            continue;
        }
        touched = true;
        out.push({
            ...msg,
            content: [{ type: "text", text: prefix }, ...user.content],
        });
    }
    return touched ? out : messages;
}
function parseMessageTimestamp(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }
    if (typeof value === "string") {
        const parsed = Date.parse(value);
        if (Number.isFinite(parsed)) {
            return parsed;
        }
    }
    return null;
}
function stripStaleAssistantUsageBeforeLatestCompaction(messages) {
    let latestCompactionSummaryIndex = -1;
    let latestCompactionTimestamp = null;
    for (let i = 0; i < messages.length; i += 1) {
        const entry = messages[i];
        if (entry?.role !== "compactionSummary") {
            continue;
        }
        latestCompactionSummaryIndex = i;
        latestCompactionTimestamp = parseMessageTimestamp(entry.timestamp ?? null);
    }
    if (latestCompactionSummaryIndex === -1) {
        return messages;
    }
    const out = [...messages];
    let touched = false;
    for (let i = 0; i < out.length; i += 1) {
        const candidate = out[i];
        if (!candidate || candidate.role !== "assistant") {
            continue;
        }
        if (!candidate.usage || typeof candidate.usage !== "object") {
            continue;
        }
        const messageTimestamp = parseMessageTimestamp(candidate.timestamp);
        const staleByTimestamp = latestCompactionTimestamp !== null &&
            messageTimestamp !== null &&
            messageTimestamp <= latestCompactionTimestamp;
        const staleByLegacyOrdering = i < latestCompactionSummaryIndex;
        if (!staleByTimestamp && !staleByLegacyOrdering) {
            continue;
        }
        // pi-coding-agent expects assistant usage to always be present during context
        // accounting. Keep stale snapshots structurally valid, but zeroed out.
        const candidateRecord = candidate;
        out[i] = {
            ...candidateRecord,
            usage: (0, usage_js_1.makeZeroUsageSnapshot)(),
        };
        touched = true;
    }
    return touched ? out : messages;
}
function normalizeAssistantUsageSnapshot(usage) {
    const normalized = (0, usage_js_1.normalizeUsage)((usage ?? undefined));
    if (!normalized) {
        return (0, usage_js_1.makeZeroUsageSnapshot)();
    }
    const input = normalized.input ?? 0;
    const output = normalized.output ?? 0;
    const cacheRead = normalized.cacheRead ?? 0;
    const cacheWrite = normalized.cacheWrite ?? 0;
    const totalTokens = normalized.total ?? input + output + cacheRead + cacheWrite;
    const cost = normalizeAssistantUsageCost(usage);
    return {
        input,
        output,
        cacheRead,
        cacheWrite,
        totalTokens,
        ...(cost ? { cost } : {}),
    };
}
function normalizeAssistantUsageCost(usage) {
    const base = (0, usage_js_1.makeZeroUsageSnapshot)().cost;
    if (!usage || typeof usage !== "object") {
        return undefined;
    }
    const rawCost = usage.cost;
    if (!rawCost || typeof rawCost !== "object") {
        return undefined;
    }
    const cost = rawCost;
    const inputRaw = toFiniteCostNumber(cost.input);
    const outputRaw = toFiniteCostNumber(cost.output);
    const cacheReadRaw = toFiniteCostNumber(cost.cacheRead);
    const cacheWriteRaw = toFiniteCostNumber(cost.cacheWrite);
    const totalRaw = toFiniteCostNumber(cost.total);
    if (inputRaw === undefined &&
        outputRaw === undefined &&
        cacheReadRaw === undefined &&
        cacheWriteRaw === undefined &&
        totalRaw === undefined) {
        return undefined;
    }
    const input = inputRaw ?? base.input;
    const output = outputRaw ?? base.output;
    const cacheRead = cacheReadRaw ?? base.cacheRead;
    const cacheWrite = cacheWriteRaw ?? base.cacheWrite;
    const total = totalRaw ?? input + output + cacheRead + cacheWrite;
    return { input, output, cacheRead, cacheWrite, total };
}
function toFiniteCostNumber(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function ensureAssistantUsageSnapshots(messages) {
    if (messages.length === 0) {
        return messages;
    }
    let touched = false;
    const out = [...messages];
    for (let i = 0; i < out.length; i += 1) {
        const message = out[i];
        if (!message || message.role !== "assistant") {
            continue;
        }
        const normalizedUsage = normalizeAssistantUsageSnapshot(message.usage);
        const usageCost = message.usage && typeof message.usage === "object"
            ? message.usage.cost
            : undefined;
        const normalizedCost = normalizedUsage.cost;
        if (message.usage &&
            typeof message.usage === "object" &&
            message.usage.input === normalizedUsage.input &&
            message.usage.output === normalizedUsage.output &&
            message.usage.cacheRead === normalizedUsage.cacheRead &&
            message.usage.cacheWrite === normalizedUsage.cacheWrite &&
            message.usage.totalTokens === normalizedUsage.totalTokens &&
            ((normalizedCost &&
                usageCost &&
                typeof usageCost === "object" &&
                usageCost.input === normalizedCost.input &&
                usageCost.output === normalizedCost.output &&
                usageCost.cacheRead === normalizedCost.cacheRead &&
                usageCost.cacheWrite === normalizedCost.cacheWrite &&
                usageCost.total === normalizedCost.total) ||
                (!normalizedCost && usageCost === undefined))) {
            continue;
        }
        out[i] = {
            ...message,
            usage: normalizedUsage,
        };
        touched = true;
    }
    return touched ? out : messages;
}
function createProviderReplaySessionState(sessionManager) {
    return {
        getCustomEntries() {
            try {
                const customEntries = [];
                for (const entry of sessionManager.getEntries()) {
                    const candidate = entry;
                    if (candidate?.type !== "custom" || typeof candidate.customType !== "string") {
                        continue;
                    }
                    const customType = candidate.customType.trim();
                    if (!customType) {
                        continue;
                    }
                    customEntries.push({
                        customType,
                        data: candidate.data,
                    });
                }
                return customEntries;
            }
            catch {
                return [];
            }
        },
        appendCustomEntry(customType, data) {
            try {
                sessionManager.appendCustomEntry(customType, data);
            }
            catch {
                // ignore persistence failures
            }
        },
    };
}
function readLastModelSnapshot(sessionManager) {
    try {
        const entries = sessionManager.getEntries();
        for (let i = entries.length - 1; i >= 0; i -= 1) {
            const entry = entries[i];
            if (entry?.type !== "custom" || entry?.customType !== MODEL_SNAPSHOT_CUSTOM_TYPE) {
                continue;
            }
            const data = entry?.data;
            if (data && typeof data === "object") {
                return data;
            }
        }
    }
    catch {
        return null;
    }
    return null;
}
function appendModelSnapshot(sessionManager, data) {
    try {
        sessionManager.appendCustomEntry(MODEL_SNAPSHOT_CUSTOM_TYPE, data);
    }
    catch {
        // ignore persistence failures
    }
}
function isSameModelSnapshot(a, b) {
    const normalize = (value) => value ?? "";
    return (normalize(a.provider) === normalize(b.provider) &&
        normalize(a.modelApi) === normalize(b.modelApi) &&
        normalize(a.modelId) === normalize(b.modelId));
}
/**
 * Applies the generic replay-history cleanup pipeline before provider-owned
 * replay hooks run.
 */
async function sanitizeSessionHistory(params) {
    // Keep docs/reference/transcript-hygiene.md in sync with any logic changes here.
    const policy = params.policy ??
        (0, transcript_policy_js_1.resolveTranscriptPolicy)({
            modelApi: params.modelApi,
            provider: params.provider,
            modelId: params.modelId,
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
            model: params.model,
        });
    const withInterSessionMarkers = annotateInterSessionUserMessages(params.messages);
    const allowProviderOwnedThinkingReplay = (0, transcript_policy_js_1.shouldAllowProviderOwnedThinkingReplay)({
        modelApi: params.modelApi,
        policy,
    });
    const isOpenAIResponsesApi = params.modelApi === "openai-responses" ||
        params.modelApi === "openai-codex-responses" ||
        params.modelApi === "azure-openai-responses";
    const sanitizedImages = await (0, pi_embedded_helpers_js_1.sanitizeSessionMessagesImages)(withInterSessionMarkers, "session:history", {
        sanitizeMode: policy.sanitizeMode,
        sanitizeToolCallIds: policy.sanitizeToolCallIds && !allowProviderOwnedThinkingReplay && !isOpenAIResponsesApi,
        toolCallIdMode: policy.toolCallIdMode,
        preserveNativeAnthropicToolUseIds: policy.preserveNativeAnthropicToolUseIds,
        preserveSignatures: policy.preserveSignatures,
        sanitizeThoughtSignatures: policy.sanitizeThoughtSignatures,
        ...(0, image_sanitization_js_1.resolveImageSanitizationLimits)(params.config),
    });
    const droppedThinking = policy.dropThinkingBlocks
        ? (0, thinking_js_1.dropThinkingBlocks)(sanitizedImages)
        : sanitizedImages;
    const sanitizedToolCalls = (0, session_transcript_repair_js_1.sanitizeToolCallInputs)(droppedThinking, {
        allowedToolNames: params.allowedToolNames,
        allowProviderOwnedThinkingReplay,
    });
    // OpenAI's fc_* pairing downgrade needs the raw call_id|fc_id separator intact,
    // but displaced tool results must first be repaired back next to their
    // assistant turn so the downgrade can rewrite both sides consistently.
    const openAIRepairedToolCalls = isOpenAIResponsesApi && policy.repairToolUseResultPairing
        ? (0, session_transcript_repair_js_1.sanitizeToolUseResultPairing)(sanitizedToolCalls, {
            erroredAssistantResultPolicy: "drop",
        })
        : sanitizedToolCalls;
    const openAISafeToolCalls = isOpenAIResponsesApi
        ? (0, pi_embedded_helpers_js_1.downgradeOpenAIFunctionCallReasoningPairs)((0, pi_embedded_helpers_js_1.downgradeOpenAIReasoningBlocks)(openAIRepairedToolCalls))
        : sanitizedToolCalls;
    const sanitizedToolIds = policy.sanitizeToolCallIds && policy.toolCallIdMode
        ? (0, tool_call_id_js_1.sanitizeToolCallIdsForCloudCodeAssist)(openAISafeToolCalls, policy.toolCallIdMode, {
            preserveNativeAnthropicToolUseIds: policy.preserveNativeAnthropicToolUseIds,
            preserveReplaySafeThinkingToolCallIds: allowProviderOwnedThinkingReplay,
            allowedToolNames: params.allowedToolNames,
        })
        : openAISafeToolCalls;
    const repairedTools = !isOpenAIResponsesApi && policy.repairToolUseResultPairing
        ? (0, session_transcript_repair_js_1.sanitizeToolUseResultPairing)(sanitizedToolIds, {
            erroredAssistantResultPolicy: "drop",
        })
        : sanitizedToolIds;
    const sanitizedToolResults = (0, session_transcript_repair_js_1.stripToolResultDetails)(repairedTools);
    const sanitizedCompactionUsage = ensureAssistantUsageSnapshots(stripStaleAssistantUsageBeforeLatestCompaction(sanitizedToolResults));
    const hasSnapshot = Boolean(params.provider || params.modelApi || params.modelId);
    const priorSnapshot = hasSnapshot ? readLastModelSnapshot(params.sessionManager) : null;
    const modelChanged = priorSnapshot
        ? !isSameModelSnapshot(priorSnapshot, {
            timestamp: 0,
            provider: params.provider,
            modelApi: params.modelApi,
            modelId: params.modelId,
        })
        : false;
    const provider = params.provider?.trim();
    const providerSanitized = provider && provider.length > 0
        ? await (0, provider_runtime_js_1.sanitizeProviderReplayHistoryWithPlugin)({
            provider,
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
            context: {
                config: params.config,
                workspaceDir: params.workspaceDir,
                env: params.env,
                provider,
                modelId: params.modelId,
                modelApi: params.modelApi,
                model: params.model,
                sessionId: params.sessionId,
                messages: sanitizedCompactionUsage,
                allowedToolNames: params.allowedToolNames,
                sessionState: createProviderReplaySessionState(params.sessionManager),
            },
        })
        : undefined;
    const sanitizedWithProvider = providerSanitized ?? sanitizedCompactionUsage;
    if (hasSnapshot && (!priorSnapshot || modelChanged)) {
        appendModelSnapshot(params.sessionManager, {
            timestamp: Date.now(),
            provider: params.provider,
            modelApi: params.modelApi,
            modelId: params.modelId,
        });
    }
    if (!policy.applyGoogleTurnOrdering) {
        return sanitizedWithProvider;
    }
    // Strict OpenAI-compatible providers (vLLM, Gemma, etc.) also reject
    // conversations that start with an assistant turn (e.g. delivery-mirror
    // messages after /new). Provider hooks may already have applied a
    // provider-owned ordering rewrite above; keep this generic fallback for the
    // strict OpenAI-compatible path and for any provider that leaves assistant-
    // first repair to core. See #38962.
    return (0, pi_embedded_helpers_js_1.sanitizeGoogleTurnOrdering)(sanitizedWithProvider);
}
/**
 * Runs provider-owned replay validation before falling back to the remaining
 * generic validator pipeline.
 */
async function validateReplayTurns(params) {
    const policy = params.policy ??
        (0, transcript_policy_js_1.resolveTranscriptPolicy)({
            modelApi: params.modelApi,
            provider: params.provider,
            modelId: params.modelId,
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
            model: params.model,
        });
    const provider = params.provider?.trim();
    if (provider) {
        const providerValidated = await (0, provider_runtime_js_1.validateProviderReplayTurnsWithPlugin)({
            provider,
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
            context: {
                config: params.config,
                workspaceDir: params.workspaceDir,
                env: params.env,
                provider,
                modelId: params.modelId,
                modelApi: params.modelApi,
                model: params.model,
                sessionId: params.sessionId,
                messages: params.messages,
            },
        });
        if (providerValidated) {
            return providerValidated;
        }
    }
    const validatedGemini = policy.validateGeminiTurns
        ? (0, pi_embedded_helpers_js_1.validateGeminiTurns)(params.messages)
        : params.messages;
    return policy.validateAnthropicTurns ? (0, pi_embedded_helpers_js_1.validateAnthropicTurns)(validatedGemini) : validatedGemini;
}
