"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isDirectiveOnly = isDirectiveOnly;
const mentions_js_1 = require("./mentions.js");
function isDirectiveOnly(params) {
    const { directives, cleanedBody, ctx, cfg, agentId, isGroup } = params;
    if (!directives.hasThinkDirective &&
        !directives.hasVerboseDirective &&
        !directives.hasTraceDirective &&
        !directives.hasFastDirective &&
        !directives.hasReasoningDirective &&
        !directives.hasElevatedDirective &&
        !directives.hasExecDirective &&
        !directives.hasModelDirective &&
        !directives.hasQueueDirective) {
        return false;
    }
    const stripped = (0, mentions_js_1.stripStructuralPrefixes)(cleanedBody ?? "");
    const noMentions = isGroup ? (0, mentions_js_1.stripMentions)(stripped, ctx, cfg, agentId) : stripped;
    return noMentions.length === 0;
}
