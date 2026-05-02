"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeNonEmptyString = normalizeNonEmptyString;
exports.normalizeStringArray = normalizeStringArray;
const channel_config_helpers_1 = require("openclaw/plugin-sdk/channel-config-helpers");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeNonEmptyString(value) {
    return typeof value === "string" ? ((0, string_coerce_js_1.normalizeOptionalString)(value) ?? null) : null;
}
function normalizeStringArray(value) {
    return Array.isArray(value) ? (0, channel_config_helpers_1.mapAllowFromEntries)(value) : [];
}
