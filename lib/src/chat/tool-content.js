"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeToolContentType = normalizeToolContentType;
exports.isToolCallContentType = isToolCallContentType;
exports.isToolResultContentType = isToolResultContentType;
exports.isToolCallBlock = isToolCallBlock;
exports.isToolResultBlock = isToolResultBlock;
exports.resolveToolBlockArgs = resolveToolBlockArgs;
exports.resolveToolUseId = resolveToolUseId;
function normalizeToolContentType(value) {
    return typeof value === "string" ? value.toLowerCase() : "";
}
function isToolCallContentType(value) {
    const type = normalizeToolContentType(value);
    return type === "toolcall" || type === "tool_call" || type === "tooluse" || type === "tool_use";
}
function isToolResultContentType(value) {
    const type = normalizeToolContentType(value);
    return type === "toolresult" || type === "tool_result";
}
function isToolCallBlock(block) {
    return isToolCallContentType(block.type);
}
function isToolResultBlock(block) {
    return isToolResultContentType(block.type);
}
function resolveToolBlockArgs(block) {
    return block.args ?? block.arguments ?? block.input;
}
function resolveToolUseId(block) {
    const id = (typeof block.id === "string" && block.id.trim()) ||
        (typeof block.tool_use_id === "string" && block.tool_use_id.trim()) ||
        (typeof block.toolUseId === "string" && block.toolUseId.trim());
    return id || undefined;
}
