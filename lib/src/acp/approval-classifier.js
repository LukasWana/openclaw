"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveToolNameForPermission = resolveToolNameForPermission;
exports.classifyAcpToolApproval = classifyAcpToolApproval;
const node_os_1 = require("node:os");
const node_path_1 = __importDefault(require("node:path"));
const tool_catalog_js_1 = require("../agents/tool-catalog.js");
const tool_mutation_js_1 = require("../agents/tool-mutation.js");
const tool_policy_js_1 = require("../agents/tool-policy.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const record_shared_js_1 = require("./record-shared.js");
const SAFE_SEARCH_TOOL_IDS = new Set(["search", "web_search", "memory_search"]);
const TRUSTED_SAFE_TOOL_ALIASES = new Set(["search"]);
const EXEC_CAPABLE_TOOL_IDS = new Set([
    "exec",
    "spawn",
    "shell",
    "bash",
    "process",
    "code_execution",
]);
const CONTROL_PLANE_TOOL_IDS = new Set(["sessions_spawn", "sessions_send", "session_status"]);
function readFirstStringValue(source, keys) {
    if (!source) {
        return undefined;
    }
    for (const key of keys) {
        const value = (0, string_coerce_js_1.normalizeOptionalString)(source[key]);
        if (value) {
            return value;
        }
    }
    return undefined;
}
function normalizeToolName(value) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value);
    if (!normalized || normalized.length > 128) {
        return undefined;
    }
    return /^[a-z0-9._-]+$/.test(normalized) ? normalized : undefined;
}
function parseToolNameFromTitle(title) {
    if (!title) {
        return undefined;
    }
    const head = (0, string_coerce_js_1.normalizeOptionalString)(title.split(":", 1)[0]);
    return head ? normalizeToolName(head) : undefined;
}
function resolveToolNameForPermission(params) {
    const toolCall = params.toolCall;
    const toolMeta = (0, record_shared_js_1.asRecord)(toolCall?._meta);
    const rawInput = (0, record_shared_js_1.asRecord)(toolCall?.rawInput);
    const fromMeta = readFirstStringValue(toolMeta, ["toolName", "tool_name", "name"]);
    const fromRawInput = readFirstStringValue(rawInput, ["tool", "toolName", "tool_name", "name"]);
    const fromTitle = parseToolNameFromTitle(toolCall?.title);
    const metaName = fromMeta ? normalizeToolName(fromMeta) : undefined;
    const rawInputName = fromRawInput ? normalizeToolName(fromRawInput) : undefined;
    const titleName = fromTitle;
    if ((fromMeta && !metaName) || (fromRawInput && !rawInputName)) {
        return undefined;
    }
    if (metaName && titleName && metaName !== titleName) {
        return undefined;
    }
    if (rawInputName && metaName && rawInputName !== metaName) {
        return undefined;
    }
    if (rawInputName && titleName && rawInputName !== titleName) {
        return undefined;
    }
    return metaName ?? titleName ?? rawInputName;
}
function extractPathFromToolTitle(toolTitle, toolName) {
    if (!toolTitle) {
        return undefined;
    }
    const separator = toolTitle.indexOf(":");
    if (separator < 0) {
        return undefined;
    }
    const tail = toolTitle.slice(separator + 1).trim();
    if (!tail) {
        return undefined;
    }
    const keyedMatch = tail.match(/(?:^|,\s*)(?:path|file_path|filePath)\s*:\s*([^,]+)/);
    if (keyedMatch?.[1]) {
        return keyedMatch[1].trim();
    }
    return toolName === "read" ? tail : undefined;
}
function resolveToolPathCandidate(params, toolName, toolTitle) {
    const rawInput = (0, record_shared_js_1.asRecord)(params.toolCall?.rawInput);
    return (readFirstStringValue(rawInput, ["path", "file_path", "filePath"]) ??
        extractPathFromToolTitle(toolTitle, toolName));
}
function resolveAbsoluteScopedPath(value, cwd) {
    let candidate = value.trim();
    if (!candidate) {
        return undefined;
    }
    if (candidate.startsWith("file://")) {
        try {
            const parsed = new URL(candidate);
            candidate = decodeURIComponent(parsed.pathname || "");
        }
        catch {
            return undefined;
        }
    }
    if (candidate === "~") {
        candidate = (0, node_os_1.homedir)();
    }
    else if (candidate.startsWith("~/")) {
        candidate = node_path_1.default.join((0, node_os_1.homedir)(), candidate.slice(2));
    }
    return node_path_1.default.isAbsolute(candidate) ? node_path_1.default.normalize(candidate) : node_path_1.default.resolve(cwd, candidate);
}
function isReadToolCallScopedToCwd(params, toolName, toolTitle, cwd) {
    if (toolName !== "read") {
        return false;
    }
    const rawPath = resolveToolPathCandidate(params, toolName, toolTitle);
    if (!rawPath) {
        return false;
    }
    const absolutePath = resolveAbsoluteScopedPath(rawPath, cwd);
    if (!absolutePath) {
        return false;
    }
    const root = node_path_1.default.resolve(cwd);
    const relative = node_path_1.default.relative(root, absolutePath);
    return relative === "" || (!relative.startsWith("..") && !node_path_1.default.isAbsolute(relative));
}
function classifyAcpToolApproval(params) {
    const toolName = resolveToolNameForPermission(params);
    if (!toolName) {
        return { toolName: undefined, approvalClass: "unknown", autoApprove: false };
    }
    const isTrustedToolId = (0, tool_catalog_js_1.isKnownCoreToolId)(toolName) || TRUSTED_SAFE_TOOL_ALIASES.has(toolName);
    if (toolName === "read" && isTrustedToolId) {
        const autoApprove = isReadToolCallScopedToCwd(params, toolName, params.toolCall?.title ?? undefined, params.cwd);
        return {
            toolName,
            approvalClass: autoApprove ? "readonly_scoped" : "other",
            autoApprove,
        };
    }
    if (SAFE_SEARCH_TOOL_IDS.has(toolName) && isTrustedToolId) {
        return { toolName, approvalClass: "readonly_search", autoApprove: true };
    }
    const ownerOnlyApprovalClass = (0, tool_policy_js_1.resolveOwnerOnlyToolApprovalClass)(toolName);
    if (ownerOnlyApprovalClass) {
        return { toolName, approvalClass: ownerOnlyApprovalClass, autoApprove: false };
    }
    if (EXEC_CAPABLE_TOOL_IDS.has(toolName)) {
        return { toolName, approvalClass: "exec_capable", autoApprove: false };
    }
    if (CONTROL_PLANE_TOOL_IDS.has(toolName)) {
        return { toolName, approvalClass: "control_plane", autoApprove: false };
    }
    if ((0, tool_mutation_js_1.isMutatingToolCall)(toolName, params.toolCall?.rawInput)) {
        return { toolName, approvalClass: "mutating", autoApprove: false };
    }
    return { toolName, approvalClass: "other", autoApprove: false };
}
