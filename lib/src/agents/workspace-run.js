"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.redactRunIdentifier = redactRunIdentifier;
exports.resolveRunWorkspaceDir = resolveRunWorkspaceDir;
const logger_js_1 = require("../logger.js");
const redact_identifier_js_1 = require("../logging/redact-identifier.js");
const session_key_js_1 = require("../routing/session-key.js");
const utils_js_1 = require("../utils.js");
const agent_scope_js_1 = require("./agent-scope.js");
const sanitize_for_prompt_js_1 = require("./sanitize-for-prompt.js");
function resolveRunAgentId(params) {
    const rawSessionKey = params.sessionKey?.trim() ?? "";
    const shape = (0, session_key_js_1.classifySessionKeyShape)(rawSessionKey);
    if (shape === "malformed_agent") {
        throw new Error("Malformed agent session key; refusing workspace resolution.");
    }
    const explicit = typeof params.agentId === "string" && params.agentId.trim()
        ? (0, session_key_js_1.normalizeAgentId)(params.agentId)
        : undefined;
    if (explicit) {
        return { agentId: explicit, agentIdSource: "explicit" };
    }
    const defaultAgentId = (0, agent_scope_js_1.resolveDefaultAgentId)(params.config ?? {});
    if (shape === "missing" || shape === "legacy_or_alias") {
        return {
            agentId: defaultAgentId || session_key_js_1.DEFAULT_AGENT_ID,
            agentIdSource: "default",
        };
    }
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(rawSessionKey);
    if (parsed?.agentId) {
        return {
            agentId: (0, session_key_js_1.normalizeAgentId)(parsed.agentId),
            agentIdSource: "session_key",
        };
    }
    // Defensive fallback, should be unreachable for non-malformed shapes.
    return {
        agentId: defaultAgentId || session_key_js_1.DEFAULT_AGENT_ID,
        agentIdSource: "default",
    };
}
function redactRunIdentifier(value) {
    return (0, redact_identifier_js_1.redactIdentifier)(value, { len: 12 });
}
function resolveRunWorkspaceDir(params) {
    const requested = params.workspaceDir;
    const { agentId, agentIdSource } = resolveRunAgentId({
        sessionKey: params.sessionKey,
        agentId: params.agentId,
        config: params.config,
    });
    if (typeof requested === "string") {
        const trimmed = requested.trim();
        if (trimmed) {
            const sanitized = (0, sanitize_for_prompt_js_1.sanitizeForPromptLiteral)(trimmed);
            if (sanitized !== trimmed) {
                (0, logger_js_1.logWarn)("Control/format characters stripped from workspaceDir (OC-19 hardening).");
            }
            return {
                workspaceDir: (0, utils_js_1.resolveUserPath)(sanitized),
                usedFallback: false,
                agentId,
                agentIdSource,
            };
        }
    }
    const fallbackReason = requested == null ? "missing" : typeof requested === "string" ? "blank" : "invalid_type";
    const fallbackWorkspace = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.config ?? {}, agentId);
    const sanitizedFallback = (0, sanitize_for_prompt_js_1.sanitizeForPromptLiteral)(fallbackWorkspace);
    if (sanitizedFallback !== fallbackWorkspace) {
        (0, logger_js_1.logWarn)("Control/format characters stripped from fallback workspaceDir (OC-19 hardening).");
    }
    return {
        workspaceDir: (0, utils_js_1.resolveUserPath)(sanitizedFallback),
        usedFallback: true,
        fallbackReason,
        agentId,
        agentIdSource,
    };
}
