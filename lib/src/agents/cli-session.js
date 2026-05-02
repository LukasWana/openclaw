"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hashCliSessionText = hashCliSessionText;
exports.getCliSessionBinding = getCliSessionBinding;
exports.getCliSessionId = getCliSessionId;
exports.setCliSessionId = setCliSessionId;
exports.setCliSessionBinding = setCliSessionBinding;
exports.clearCliSession = clearCliSession;
exports.clearAllCliSessions = clearAllCliSessions;
exports.resolveCliSessionReuse = resolveCliSessionReuse;
const node_crypto_1 = __importDefault(require("node:crypto"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const model_selection_js_1 = require("./model-selection.js");
const CLAUDE_CLI_BACKEND_ID = "claude-cli";
function hashCliSessionText(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return undefined;
    }
    return node_crypto_1.default.createHash("sha256").update(trimmed).digest("hex");
}
function getCliSessionBinding(entry, provider) {
    if (!entry) {
        return undefined;
    }
    const normalized = (0, model_selection_js_1.normalizeProviderId)(provider);
    const fromBindings = entry.cliSessionBindings?.[normalized];
    const bindingSessionId = (0, string_coerce_js_1.normalizeOptionalString)(fromBindings?.sessionId);
    if (bindingSessionId) {
        return {
            sessionId: bindingSessionId,
            authProfileId: (0, string_coerce_js_1.normalizeOptionalString)(fromBindings?.authProfileId),
            authEpoch: (0, string_coerce_js_1.normalizeOptionalString)(fromBindings?.authEpoch),
            extraSystemPromptHash: (0, string_coerce_js_1.normalizeOptionalString)(fromBindings?.extraSystemPromptHash),
            mcpConfigHash: (0, string_coerce_js_1.normalizeOptionalString)(fromBindings?.mcpConfigHash),
        };
    }
    const fromMap = entry.cliSessionIds?.[normalized];
    const normalizedFromMap = (0, string_coerce_js_1.normalizeOptionalString)(fromMap);
    if (normalizedFromMap) {
        return { sessionId: normalizedFromMap };
    }
    if (normalized === CLAUDE_CLI_BACKEND_ID) {
        const legacy = (0, string_coerce_js_1.normalizeOptionalString)(entry.claudeCliSessionId);
        if (legacy) {
            return { sessionId: legacy };
        }
    }
    return undefined;
}
function getCliSessionId(entry, provider) {
    return getCliSessionBinding(entry, provider)?.sessionId;
}
function setCliSessionId(entry, provider, sessionId) {
    setCliSessionBinding(entry, provider, { sessionId });
}
function setCliSessionBinding(entry, provider, binding) {
    const normalized = (0, model_selection_js_1.normalizeProviderId)(provider);
    const trimmed = binding.sessionId.trim();
    if (!trimmed) {
        return;
    }
    entry.cliSessionBindings = {
        ...entry.cliSessionBindings,
        [normalized]: {
            sessionId: trimmed,
            ...((0, string_coerce_js_1.normalizeOptionalString)(binding.authProfileId)
                ? { authProfileId: (0, string_coerce_js_1.normalizeOptionalString)(binding.authProfileId) }
                : {}),
            ...((0, string_coerce_js_1.normalizeOptionalString)(binding.authEpoch)
                ? { authEpoch: (0, string_coerce_js_1.normalizeOptionalString)(binding.authEpoch) }
                : {}),
            ...((0, string_coerce_js_1.normalizeOptionalString)(binding.extraSystemPromptHash)
                ? { extraSystemPromptHash: (0, string_coerce_js_1.normalizeOptionalString)(binding.extraSystemPromptHash) }
                : {}),
            ...((0, string_coerce_js_1.normalizeOptionalString)(binding.mcpConfigHash)
                ? { mcpConfigHash: (0, string_coerce_js_1.normalizeOptionalString)(binding.mcpConfigHash) }
                : {}),
        },
    };
    entry.cliSessionIds = { ...entry.cliSessionIds, [normalized]: trimmed };
    if (normalized === CLAUDE_CLI_BACKEND_ID) {
        entry.claudeCliSessionId = trimmed;
    }
}
function clearCliSession(entry, provider) {
    const normalized = (0, model_selection_js_1.normalizeProviderId)(provider);
    if (entry.cliSessionBindings?.[normalized] !== undefined) {
        const next = { ...entry.cliSessionBindings };
        delete next[normalized];
        entry.cliSessionBindings = Object.keys(next).length > 0 ? next : undefined;
    }
    if (entry.cliSessionIds?.[normalized] !== undefined) {
        const next = { ...entry.cliSessionIds };
        delete next[normalized];
        entry.cliSessionIds = Object.keys(next).length > 0 ? next : undefined;
    }
    if (normalized === CLAUDE_CLI_BACKEND_ID) {
        delete entry.claudeCliSessionId;
    }
}
function clearAllCliSessions(entry) {
    delete entry.cliSessionBindings;
    delete entry.cliSessionIds;
    delete entry.claudeCliSessionId;
}
function resolveCliSessionReuse(params) {
    const binding = params.binding;
    const sessionId = (0, string_coerce_js_1.normalizeOptionalString)(binding?.sessionId);
    if (!sessionId) {
        return {};
    }
    const currentAuthProfileId = (0, string_coerce_js_1.normalizeOptionalString)(params.authProfileId);
    const currentAuthEpoch = (0, string_coerce_js_1.normalizeOptionalString)(params.authEpoch);
    const currentExtraSystemPromptHash = (0, string_coerce_js_1.normalizeOptionalString)(params.extraSystemPromptHash);
    const currentMcpConfigHash = (0, string_coerce_js_1.normalizeOptionalString)(params.mcpConfigHash);
    const storedAuthProfileId = (0, string_coerce_js_1.normalizeOptionalString)(binding?.authProfileId);
    if (storedAuthProfileId !== currentAuthProfileId) {
        return { invalidatedReason: "auth-profile" };
    }
    const storedAuthEpoch = (0, string_coerce_js_1.normalizeOptionalString)(binding?.authEpoch);
    if (storedAuthEpoch !== currentAuthEpoch) {
        return { invalidatedReason: "auth-epoch" };
    }
    const storedExtraSystemPromptHash = (0, string_coerce_js_1.normalizeOptionalString)(binding?.extraSystemPromptHash);
    if (storedExtraSystemPromptHash !== currentExtraSystemPromptHash) {
        return { invalidatedReason: "system-prompt" };
    }
    const storedMcpConfigHash = (0, string_coerce_js_1.normalizeOptionalString)(binding?.mcpConfigHash);
    if (storedMcpConfigHash !== currentMcpConfigHash) {
        return { invalidatedReason: "mcp" };
    }
    return { sessionId };
}
