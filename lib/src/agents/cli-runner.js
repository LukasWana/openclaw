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
exports.runCliAgent = runCliAgent;
exports.runPreparedCliAgent = runPreparedCliAgent;
exports.buildRunClaudeCliAgentParams = buildRunClaudeCliAgentParams;
exports.runClaudeCliAgent = runClaudeCliAgent;
const errors_js_1 = require("../infra/errors.js");
const failover_error_js_1 = require("./failover-error.js");
const pi_embedded_helpers_js_1 = require("./pi-embedded-helpers.js");
async function runCliAgent(params) {
    const { prepareCliRunContext } = await Promise.resolve().then(() => __importStar(require("./cli-runner/prepare.runtime.js")));
    const context = await prepareCliRunContext(params);
    return runPreparedCliAgent(context);
}
async function runPreparedCliAgent(context) {
    const { executePreparedCliRun } = await Promise.resolve().then(() => __importStar(require("./cli-runner/execute.runtime.js")));
    const { params } = context;
    const buildCliRunResult = (resultParams) => {
        const text = resultParams.output.text?.trim();
        const rawText = resultParams.output.rawText?.trim();
        const payloads = text ? [{ text }] : undefined;
        return {
            payloads,
            meta: {
                durationMs: Date.now() - context.started,
                ...(resultParams.output.finalPromptText
                    ? { finalPromptText: resultParams.output.finalPromptText }
                    : {}),
                ...(text || rawText
                    ? {
                        ...(text ? { finalAssistantVisibleText: text } : {}),
                        ...(rawText ? { finalAssistantRawText: rawText } : {}),
                    }
                    : {}),
                systemPromptReport: context.systemPromptReport,
                executionTrace: {
                    winnerProvider: params.provider,
                    winnerModel: context.modelId,
                    attempts: [
                        {
                            provider: params.provider,
                            model: context.modelId,
                            result: "success",
                        },
                    ],
                    fallbackUsed: false,
                    runner: "cli",
                },
                requestShaping: {
                    ...(params.thinkLevel ? { thinking: params.thinkLevel } : {}),
                    ...(params.authProfileId ? { authMode: "auth-profile" } : {}),
                },
                completion: {
                    finishReason: "stop",
                    stopReason: "completed",
                    refusal: false,
                },
                agentMeta: {
                    sessionId: resultParams.effectiveCliSessionId ?? params.sessionId ?? "",
                    provider: params.provider,
                    model: context.modelId,
                    usage: resultParams.output.usage,
                    ...(resultParams.effectiveCliSessionId
                        ? {
                            cliSessionBinding: {
                                sessionId: resultParams.effectiveCliSessionId,
                                ...(params.authProfileId ? { authProfileId: params.authProfileId } : {}),
                                ...(context.authEpoch ? { authEpoch: context.authEpoch } : {}),
                                ...(context.extraSystemPromptHash
                                    ? { extraSystemPromptHash: context.extraSystemPromptHash }
                                    : {}),
                                ...(context.preparedBackend.mcpConfigHash
                                    ? { mcpConfigHash: context.preparedBackend.mcpConfigHash }
                                    : {}),
                            },
                        }
                        : {}),
                },
            },
        };
    };
    // Try with the provided CLI session ID first
    try {
        try {
            const output = await executePreparedCliRun(context, context.reusableCliSession.sessionId);
            const effectiveCliSessionId = output.sessionId ?? context.reusableCliSession.sessionId;
            return buildCliRunResult({ output, effectiveCliSessionId });
        }
        catch (err) {
            if ((0, failover_error_js_1.isFailoverError)(err)) {
                const retryableSessionId = context.reusableCliSession.sessionId ?? params.cliSessionId;
                // Check if this is a session expired error and we have a session to clear
                if (err.reason === "session_expired" && retryableSessionId && params.sessionKey) {
                    // Clear the expired session ID from the session entry
                    // This requires access to the session store, which we don't have here
                    // We'll need to modify the caller to handle this case
                    // For now, retry without the session ID to create a new session
                    const output = await executePreparedCliRun(context, undefined);
                    const effectiveCliSessionId = output.sessionId;
                    return buildCliRunResult({ output, effectiveCliSessionId });
                }
                throw err;
            }
            const message = (0, errors_js_1.formatErrorMessage)(err);
            if ((0, pi_embedded_helpers_js_1.isFailoverErrorMessage)(message, { provider: params.provider })) {
                const reason = (0, pi_embedded_helpers_js_1.classifyFailoverReason)(message, { provider: params.provider }) ?? "unknown";
                const status = (0, failover_error_js_1.resolveFailoverStatus)(reason);
                throw new failover_error_js_1.FailoverError(message, {
                    reason,
                    provider: params.provider,
                    model: context.modelId,
                    status,
                });
            }
            throw err;
        }
    }
    finally {
        await context.preparedBackend.cleanup?.();
    }
}
function buildRunClaudeCliAgentParams(params) {
    return {
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        agentId: params.agentId,
        sessionFile: params.sessionFile,
        workspaceDir: params.workspaceDir,
        config: params.config,
        prompt: params.prompt,
        provider: params.provider ?? "claude-cli",
        model: params.model ?? "opus",
        thinkLevel: params.thinkLevel,
        timeoutMs: params.timeoutMs,
        runId: params.runId,
        extraSystemPrompt: params.extraSystemPrompt,
        ownerNumbers: params.ownerNumbers,
        // Legacy `claudeSessionId` callers predate the shared CLI session contract.
        // Ignore it here so the compatibility wrapper does not accidentally resume
        // an incompatible Claude session on the generic runner path.
        images: params.images,
        senderIsOwner: params.senderIsOwner,
    };
}
async function runClaudeCliAgent(params) {
    return runCliAgent(buildRunClaudeCliAgentParams(params));
}
