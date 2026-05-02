"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.styleHealthChannelLine = styleHealthChannelLine;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const theme_js_1 = require("./theme.js");
function styleHealthChannelLine(line, rich) {
    if (!rich) {
        return line;
    }
    const colon = line.indexOf(":");
    if (colon === -1) {
        return line;
    }
    const label = line.slice(0, colon + 1);
    const detail = line.slice(colon + 1).trimStart();
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(detail);
    const applyPrefix = (prefix, color) => `${label} ${color(detail.slice(0, prefix.length))}${detail.slice(prefix.length)}`;
    if (normalized.startsWith("failed")) {
        return applyPrefix("failed", theme_js_1.theme.error);
    }
    if (normalized.startsWith("ok")) {
        return applyPrefix("ok", theme_js_1.theme.success);
    }
    if (normalized.startsWith("linked")) {
        return applyPrefix("linked", theme_js_1.theme.success);
    }
    if (normalized.startsWith("configured")) {
        return applyPrefix("configured", theme_js_1.theme.success);
    }
    if (normalized.startsWith("not linked")) {
        return applyPrefix("not linked", theme_js_1.theme.warn);
    }
    if (normalized.startsWith("not configured")) {
        return applyPrefix("not configured", theme_js_1.theme.muted);
    }
    if (normalized.startsWith("unknown")) {
        return applyPrefix("unknown", theme_js_1.theme.warn);
    }
    return line;
}
