"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildChannelApprovalNativeTargetKey = buildChannelApprovalNativeTargetKey;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function buildChannelApprovalNativeTargetKey(target) {
    return `${(0, string_coerce_js_1.normalizeOptionalString)(target.to) ?? ""}\u0000${target.threadId == null ? "" : ((0, string_coerce_js_1.normalizeOptionalString)(String(target.threadId)) ?? "")}`;
}
