"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isExecLikeToolName = isExecLikeToolName;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const EXEC_LIKE_TOOL_NAMES = new Set(["exec", "bash"]);
function isExecLikeToolName(toolName) {
    return EXEC_LIKE_TOOL_NAMES.has((0, string_coerce_js_1.normalizeOptionalLowercaseString)(toolName) ?? "");
}
