"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOutboundAttachmentFromUrl = resolveOutboundAttachmentFromUrl;
const load_options_js_1 = require("./load-options.js");
const store_js_1 = require("./store.js");
const web_media_js_1 = require("./web-media.js");
async function resolveOutboundAttachmentFromUrl(mediaUrl, maxBytes, options) {
    const media = await (0, web_media_js_1.loadWebMedia)(mediaUrl, (0, load_options_js_1.buildOutboundMediaLoadOptions)({
        maxBytes,
        mediaAccess: options?.mediaAccess,
        mediaLocalRoots: options?.localRoots,
        mediaReadFile: options?.readFile,
    }));
    const saved = await (0, store_js_1.saveMediaBuffer)(media.buffer, media.contentType ?? undefined, "outbound", maxBytes);
    return { path: saved.path, contentType: saved.contentType };
}
