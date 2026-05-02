"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeMediaAttachments = normalizeMediaAttachments;
exports.createMediaAttachmentCache = createMediaAttachmentCache;
const attachments_js_1 = require("./attachments.js");
function normalizeMediaAttachments(ctx) {
    return (0, attachments_js_1.normalizeAttachments)(ctx);
}
function createMediaAttachmentCache(attachments, options) {
    return new attachments_js_1.MediaAttachmentCache(attachments, options);
}
