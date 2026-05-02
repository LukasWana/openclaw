"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleCompactCommand = void 0;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const globals_js_1 = require("../../globals.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const mentions_js_1 = require("./mentions.js");
function extractCompactInstructions(params) {
    const raw = (0, mentions_js_1.stripStructuralPrefixes)(params.rawBody ?? "");
    const stripped = params.isGroup
        ? (0, mentions_js_1.stripMentions)(raw, params.ctx, params.cfg, params.agentId)
        : raw;
    const trimmed = stripped.trim();
    if (!trimmed) {
        return undefined;
    }
    const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
    const prefix = lowered.startsWith("/compact") ? "/compact" : null;
    if (!prefix) {
        return undefined;
    }
    let rest = trimmed.slice(prefix.length).trimStart();
    if (rest.startsWith(":")) {
        rest = rest.slice(1).trimStart();
    }
    return rest.length ? rest : undefined;
}
function isCompactionSkipReason(reason) {
    const text = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(reason) ?? "";
    return (text.includes("nothing to compact") ||
        text.includes("below threshold") ||
        text.includes("already compacted") ||
        text.includes("no real conversation messages"));
}
function formatCompactionReason(reason) {
    const text = (0, string_coerce_js_1.normalizeOptionalString)(reason);
    if (!text) {
        return undefined;
    }
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(text);
    if (lower.includes("nothing to compact")) {
        return "nothing compactable in this session yet";
    }
    if (lower.includes("below threshold")) {
        return "context is below the compaction threshold";
    }
    if (lower.includes("already compacted")) {
        return "session was already compacted recently";
    }
    if (lower.includes("no real conversation messages")) {
        return "no real conversation messages yet";
    }
    return text;
}
const handleCompactCommand = async (params) => {
    const compactRequested = params.command.commandBodyNormalized === "/compact" ||
        params.command.commandBodyNormalized.startsWith("/compact ");
    if (!compactRequested) {
        return null;
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /compact from unauthorized sender: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    const targetSessionEntry = params.sessionStore?.[params.sessionKey] ?? params.sessionEntry;
    if (!targetSessionEntry?.sessionId) {
        return {
            shouldContinue: false,
            reply: { text: "⚙️ Compaction unavailable (missing session id)." },
        };
    }
    const runtime = await Promise.resolve().then(() => __importStar(require("./commands-compact.runtime.js")));
    const sessionId = targetSessionEntry.sessionId;
    if (runtime.isEmbeddedPiRunActive(sessionId)) {
        runtime.abortEmbeddedPiRun(sessionId);
        await runtime.waitForEmbeddedPiRunEnd(sessionId, 15000);
    }
    const sessionAgentId = params.sessionKey
        ? (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey: params.sessionKey, config: params.cfg })
        : (params.agentId ?? "main");
    const currentAgentId = params.agentId ?? "main";
    const sessionAgentDir = sessionAgentId === currentAgentId && params.agentDir
        ? params.agentDir
        : (0, agent_scope_js_1.resolveAgentDir)(params.cfg, sessionAgentId);
    const customInstructions = extractCompactInstructions({
        rawBody: params.ctx.CommandBody ?? params.ctx.RawBody ?? params.ctx.Body,
        ctx: params.ctx,
        cfg: params.cfg,
        agentId: sessionAgentId,
        isGroup: params.isGroup,
    });
    const result = await runtime.compactEmbeddedPiSession({
        sessionId,
        sessionKey: params.sessionKey,
        allowGatewaySubagentBinding: true,
        messageChannel: params.command.channel,
        groupId: targetSessionEntry.groupId,
        groupChannel: targetSessionEntry.groupChannel,
        groupSpace: targetSessionEntry.space,
        spawnedBy: targetSessionEntry.spawnedBy,
        senderId: params.command.senderId,
        senderName: params.ctx.SenderName,
        senderUsername: params.ctx.SenderUsername,
        senderE164: params.ctx.SenderE164,
        sessionFile: runtime.resolveSessionFilePath(sessionId, targetSessionEntry, runtime.resolveSessionFilePathOptions({
            agentId: sessionAgentId,
            storePath: params.storePath,
        })),
        workspaceDir: params.workspaceDir,
        agentDir: sessionAgentDir,
        config: params.cfg,
        skillsSnapshot: targetSessionEntry.skillsSnapshot,
        provider: params.provider,
        model: params.model,
        thinkLevel: params.resolvedThinkLevel ?? (await params.resolveDefaultThinkingLevel()),
        bashElevated: {
            enabled: false,
            allowed: false,
            defaultLevel: "off",
        },
        customInstructions,
        trigger: "manual",
        senderIsOwner: params.command.senderIsOwner,
        ownerNumbers: params.command.ownerList.length > 0 ? params.command.ownerList : undefined,
    });
    const compactLabel = result.ok || isCompactionSkipReason(result.reason)
        ? result.compacted
            ? result.result?.tokensBefore != null && result.result?.tokensAfter != null
                ? `Compacted (${runtime.formatTokenCount(result.result.tokensBefore)} → ${runtime.formatTokenCount(result.result.tokensAfter)})`
                : result.result?.tokensBefore
                    ? `Compacted (${runtime.formatTokenCount(result.result.tokensBefore)} before)`
                    : "Compacted"
            : "Compaction skipped"
        : "Compaction failed";
    if (result.ok && result.compacted) {
        await runtime.incrementCompactionCount({
            cfg: params.cfg,
            sessionEntry: targetSessionEntry,
            sessionStore: params.sessionStore,
            sessionKey: params.sessionKey,
            storePath: params.storePath,
            // Update token counts after compaction
            tokensAfter: result.result?.tokensAfter,
        });
    }
    // Use the post-compaction token count for context summary if available
    const tokensAfterCompaction = result.result?.tokensAfter;
    const totalTokens = tokensAfterCompaction ?? runtime.resolveFreshSessionTotalTokens(targetSessionEntry);
    const contextSummary = runtime.formatContextUsageShort(typeof totalTokens === "number" && totalTokens > 0 ? totalTokens : null, params.contextTokens ?? targetSessionEntry.contextTokens ?? null);
    const reason = formatCompactionReason(result.reason);
    const line = reason
        ? `${compactLabel}: ${reason} • ${contextSummary}`
        : `${compactLabel} • ${contextSummary}`;
    runtime.enqueueSystemEvent(line, { sessionKey: params.sessionKey });
    return { shouldContinue: false, reply: { text: `⚙️ ${line}` } };
};
exports.handleCompactCommand = handleCompactCommand;
