"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CLAUDE_CLI_PROVIDER = void 0;
exports.resolveClaudeCliBindingSessionId = resolveClaudeCliBindingSessionId;
exports.resolveClaudeCliSessionFilePath = resolveClaudeCliSessionFilePath;
exports.readClaudeCliSessionMessages = readClaudeCliSessionMessages;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const tool_content_js_1 = require("../chat/tool-content.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const session_utils_fs_js_1 = require("./session-utils.fs.js");
exports.CLAUDE_CLI_PROVIDER = "claude-cli";
const CLAUDE_PROJECTS_RELATIVE_DIR = node_path_1.default.join(".claude", "projects");
function resolveHistoryHomeDir(homeDir) {
    return (0, string_coerce_js_1.normalizeOptionalString)(homeDir) || process.env.HOME || node_os_1.default.homedir();
}
function resolveClaudeProjectsDir(homeDir) {
    return node_path_1.default.join(resolveHistoryHomeDir(homeDir), CLAUDE_PROJECTS_RELATIVE_DIR);
}
function resolveClaudeCliBindingSessionId(entry) {
    const bindingSessionId = (0, string_coerce_js_1.normalizeOptionalString)(entry?.cliSessionBindings?.[exports.CLAUDE_CLI_PROVIDER]?.sessionId);
    if (bindingSessionId) {
        return bindingSessionId;
    }
    const legacyMapSessionId = (0, string_coerce_js_1.normalizeOptionalString)(entry?.cliSessionIds?.[exports.CLAUDE_CLI_PROVIDER]);
    if (legacyMapSessionId) {
        return legacyMapSessionId;
    }
    const legacyClaudeSessionId = (0, string_coerce_js_1.normalizeOptionalString)(entry?.claudeCliSessionId);
    return legacyClaudeSessionId || undefined;
}
function resolveFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function resolveTimestampMs(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : undefined;
}
function resolveClaudeCliUsage(raw) {
    if (!raw || typeof raw !== "object") {
        return undefined;
    }
    const input = resolveFiniteNumber(raw.input_tokens);
    const output = resolveFiniteNumber(raw.output_tokens);
    const cacheRead = resolveFiniteNumber(raw.cache_read_input_tokens);
    const cacheWrite = resolveFiniteNumber(raw.cache_creation_input_tokens);
    if (input === undefined &&
        output === undefined &&
        cacheRead === undefined &&
        cacheWrite === undefined) {
        return undefined;
    }
    return {
        ...(input !== undefined ? { input } : {}),
        ...(output !== undefined ? { output } : {}),
        ...(cacheRead !== undefined ? { cacheRead } : {}),
        ...(cacheWrite !== undefined ? { cacheWrite } : {}),
    };
}
function cloneJsonValue(value) {
    return JSON.parse(JSON.stringify(value));
}
function normalizeClaudeCliContent(content, toolNameRegistry) {
    if (!Array.isArray(content)) {
        return cloneJsonValue(content);
    }
    const normalized = [];
    for (const item of content) {
        if (!item || typeof item !== "object") {
            normalized.push(cloneJsonValue(item));
            continue;
        }
        const block = cloneJsonValue(item);
        const type = typeof block.type === "string" ? block.type : "";
        if (type === "tool_use") {
            const id = (0, string_coerce_js_1.normalizeOptionalString)(block.id) ?? "";
            const name = (0, string_coerce_js_1.normalizeOptionalString)(block.name) ?? "";
            if (id && name) {
                toolNameRegistry.set(id, name);
            }
            if (block.input !== undefined && block.arguments === undefined) {
                block.arguments = cloneJsonValue(block.input);
            }
            block.type = "toolcall";
            delete block.input;
            normalized.push(block);
            continue;
        }
        if (type === "tool_result") {
            const toolUseId = (0, tool_content_js_1.resolveToolUseId)(block);
            if (!block.name && toolUseId) {
                const toolName = toolNameRegistry.get(toolUseId);
                if (toolName) {
                    block.name = toolName;
                }
            }
            normalized.push(block);
            continue;
        }
        normalized.push(block);
    }
    return normalized;
}
function getMessageBlocks(message) {
    if (!message || typeof message !== "object") {
        return null;
    }
    const content = message.content;
    return Array.isArray(content) ? content : null;
}
function isAssistantToolCallMessage(message) {
    if (!message || typeof message !== "object") {
        return false;
    }
    const role = message.role;
    if (role !== "assistant") {
        return false;
    }
    const blocks = getMessageBlocks(message);
    return Boolean(blocks && blocks.length > 0 && blocks.every(tool_content_js_1.isToolCallBlock));
}
function isUserToolResultMessage(message) {
    if (!message || typeof message !== "object") {
        return false;
    }
    const role = message.role;
    if (role !== "user") {
        return false;
    }
    const blocks = getMessageBlocks(message);
    return Boolean(blocks && blocks.length > 0 && blocks.every(tool_content_js_1.isToolResultBlock));
}
function coalesceClaudeCliToolMessages(messages) {
    const coalesced = [];
    for (let index = 0; index < messages.length; index += 1) {
        const current = messages[index];
        const next = messages[index + 1];
        if (!isAssistantToolCallMessage(current) || !isUserToolResultMessage(next)) {
            coalesced.push(current);
            continue;
        }
        const callBlocks = getMessageBlocks(current) ?? [];
        const resultBlocks = getMessageBlocks(next) ?? [];
        const callIds = new Set(callBlocks.map(tool_content_js_1.resolveToolUseId).filter((id) => Boolean(id)));
        const allResultsMatch = resultBlocks.length > 0 &&
            resultBlocks.every((block) => {
                const toolUseId = (0, tool_content_js_1.resolveToolUseId)(block);
                return Boolean(toolUseId && callIds.has(toolUseId));
            });
        if (!allResultsMatch) {
            coalesced.push(current);
            continue;
        }
        coalesced.push({
            ...current,
            content: [...callBlocks.map(cloneJsonValue), ...resultBlocks.map(cloneJsonValue)],
        });
        index += 1;
    }
    return coalesced;
}
function parseClaudeCliHistoryEntry(entry, cliSessionId, toolNameRegistry) {
    if (entry.isSidechain === true || !entry.message || typeof entry.message !== "object") {
        return null;
    }
    const type = typeof entry.type === "string" ? entry.type : undefined;
    const role = typeof entry.message.role === "string" ? entry.message.role : undefined;
    if ((type !== "user" && type !== "assistant") || role !== type) {
        return null;
    }
    const timestamp = resolveTimestampMs(entry.timestamp);
    const baseMeta = {
        importedFrom: exports.CLAUDE_CLI_PROVIDER,
        cliSessionId,
        ...((0, string_coerce_js_1.normalizeOptionalString)(entry.uuid) ? { externalId: entry.uuid } : {}),
    };
    const content = typeof entry.message.content === "string" || Array.isArray(entry.message.content)
        ? normalizeClaudeCliContent(entry.message.content, toolNameRegistry)
        : undefined;
    if (content === undefined) {
        return null;
    }
    if (type === "user") {
        return (0, session_utils_fs_js_1.attachOpenClawTranscriptMeta)({
            role: "user",
            content,
            ...(timestamp !== undefined ? { timestamp } : {}),
        }, baseMeta);
    }
    return (0, session_utils_fs_js_1.attachOpenClawTranscriptMeta)({
        role: "assistant",
        content,
        api: "anthropic-messages",
        provider: exports.CLAUDE_CLI_PROVIDER,
        ...((0, string_coerce_js_1.normalizeOptionalString)(entry.message.model) ? { model: entry.message.model } : {}),
        ...((0, string_coerce_js_1.normalizeOptionalString)(entry.message.stop_reason)
            ? { stopReason: entry.message.stop_reason }
            : {}),
        ...(resolveClaudeCliUsage(entry.message.usage)
            ? { usage: resolveClaudeCliUsage(entry.message.usage) }
            : {}),
        ...(timestamp !== undefined ? { timestamp } : {}),
    }, baseMeta);
}
function resolveClaudeCliSessionFilePath(params) {
    const projectsDir = resolveClaudeProjectsDir(params.homeDir);
    let projectEntries;
    try {
        projectEntries = node_fs_1.default.readdirSync(projectsDir, { withFileTypes: true });
    }
    catch {
        return undefined;
    }
    for (const entry of projectEntries) {
        if (!entry.isDirectory()) {
            continue;
        }
        const candidate = node_path_1.default.join(projectsDir, entry.name, `${params.cliSessionId}.jsonl`);
        if (node_fs_1.default.existsSync(candidate)) {
            return candidate;
        }
    }
    return undefined;
}
function readClaudeCliSessionMessages(params) {
    const filePath = resolveClaudeCliSessionFilePath(params);
    if (!filePath) {
        return [];
    }
    let content;
    try {
        content = node_fs_1.default.readFileSync(filePath, "utf-8");
    }
    catch {
        return [];
    }
    const messages = [];
    const toolNameRegistry = new Map();
    for (const line of content.split(/\r?\n/)) {
        if (!line.trim()) {
            continue;
        }
        try {
            const parsed = JSON.parse(line);
            const message = parseClaudeCliHistoryEntry(parsed, params.cliSessionId, toolNameRegistry);
            if (message) {
                messages.push(message);
            }
        }
        catch {
            // Ignore malformed external history entries.
        }
    }
    return coalesceClaudeCliToolMessages(messages);
}
