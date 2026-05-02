"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractModelDirective = extractModelDirective;
const model_ref_profile_js_1 = require("../agents/model-ref-profile.js");
const utils_js_1 = require("../utils.js");
function extractModelDirective(body, options) {
    if (!body) {
        return { cleaned: "", hasDirective: false };
    }
    const modelMatch = body.match(/(?:^|\s)\/model(?=$|\s|:)\s*:?\s*([A-Za-z0-9_.:@-]+(?:\/[A-Za-z0-9_.:@-]+)*)?/i);
    const aliases = (options?.aliases ?? []).map((alias) => alias.trim()).filter(Boolean);
    const aliasMatch = modelMatch || aliases.length === 0
        ? null
        : body.match(new RegExp(`(?:^|\\s)\\/(${aliases.map(utils_js_1.escapeRegExp).join("|")})(?=$|\\s|:)(?:\\s*:\\s*)?`, "i"));
    const match = modelMatch ?? aliasMatch;
    const raw = modelMatch ? modelMatch?.[1]?.trim() : aliasMatch?.[1]?.trim();
    let rawModel = raw;
    let rawProfile;
    if (raw) {
        const split = (0, model_ref_profile_js_1.splitTrailingAuthProfile)(raw);
        rawModel = split.model;
        rawProfile = split.profile;
    }
    const cleaned = match ? body.replace(match[0], " ").replace(/\s+/g, " ").trim() : body.trim();
    return {
        cleaned,
        rawModel,
        rawProfile,
        hasDirective: !!match,
    };
}
