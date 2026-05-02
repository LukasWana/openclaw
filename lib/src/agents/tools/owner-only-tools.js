"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OPENCLAW_OWNER_ONLY_CORE_TOOL_NAMES = void 0;
exports.isOpenClawOwnerOnlyCoreToolName = isOpenClawOwnerOnlyCoreToolName;
exports.OPENCLAW_OWNER_ONLY_CORE_TOOL_NAMES = ["cron", "gateway", "nodes"];
const OPENCLAW_OWNER_ONLY_CORE_TOOL_NAME_SET = new Set(exports.OPENCLAW_OWNER_ONLY_CORE_TOOL_NAMES);
function isOpenClawOwnerOnlyCoreToolName(toolName) {
    return OPENCLAW_OWNER_ONLY_CORE_TOOL_NAME_SET.has(toolName);
}
