"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSingleUseReplyToMode = isSingleUseReplyToMode;
exports.createReplyReferencePlanner = createReplyReferencePlanner;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function isSingleUseReplyToMode(mode) {
    return mode === "first" || mode === "batched";
}
function createReplyReferencePlanner(options) {
    let hasReplied = options.hasReplied ?? false;
    const allowReference = options.allowReference !== false;
    const existingId = (0, string_coerce_js_1.normalizeOptionalString)(options.existingId);
    const startId = (0, string_coerce_js_1.normalizeOptionalString)(options.startId);
    const use = () => {
        if (!allowReference) {
            return undefined;
        }
        if (options.replyToMode === "off") {
            return undefined;
        }
        const id = existingId ?? startId;
        if (!id) {
            return undefined;
        }
        if (options.replyToMode === "all") {
            hasReplied = true;
            return id;
        }
        if (isSingleUseReplyToMode(options.replyToMode) && hasReplied) {
            return undefined;
        }
        hasReplied = true;
        return id;
    };
    const markSent = () => {
        hasReplied = true;
    };
    return {
        use,
        markSent,
        hasReplied: () => hasReplied,
    };
}
