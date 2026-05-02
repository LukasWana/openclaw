"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveEmojiAndHomepage = resolveEmojiAndHomepage;
const string_coerce_js_1 = require("./string-coerce.js");
function resolveEmojiAndHomepage(params) {
    const emoji = params.metadata?.emoji ?? params.frontmatter?.emoji;
    const homepageRaw = params.metadata?.homepage ??
        params.frontmatter?.homepage ??
        params.frontmatter?.website ??
        params.frontmatter?.url;
    const homepage = (0, string_coerce_js_1.normalizeOptionalString)(homepageRaw);
    return { ...(emoji ? { emoji } : {}), ...(homepage ? { homepage } : {}) };
}
