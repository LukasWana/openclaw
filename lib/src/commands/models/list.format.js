"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.truncate = exports.formatTag = exports.formatSeparator = exports.formatKeyValue = exports.formatValue = exports.formatKey = exports.pad = exports.isRich = exports.maskApiKey = void 0;
const theme_js_1 = require("../../terminal/theme.js");
var mask_api_key_js_1 = require("../../utils/mask-api-key.js");
Object.defineProperty(exports, "maskApiKey", { enumerable: true, get: function () { return mask_api_key_js_1.maskApiKey; } });
const isRich = (opts) => (0, theme_js_1.isRich)() && !opts?.json && !opts?.plain;
exports.isRich = isRich;
const pad = (value, size) => value.padEnd(size);
exports.pad = pad;
const formatKey = (key, rich) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.warn, key);
exports.formatKey = formatKey;
const formatValue = (value, rich) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.info, value);
exports.formatValue = formatValue;
const formatKeyValue = (key, value, rich, valueColor = theme_js_1.theme.info) => `${(0, exports.formatKey)(key, rich)}=${(0, theme_js_1.colorize)(rich, valueColor, value)}`;
exports.formatKeyValue = formatKeyValue;
const formatSeparator = (rich) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, " | ");
exports.formatSeparator = formatSeparator;
const formatTag = (tag, rich) => {
    if (!rich) {
        return tag;
    }
    if (tag === "default") {
        return theme_js_1.theme.success(tag);
    }
    if (tag === "image") {
        return theme_js_1.theme.accentBright(tag);
    }
    if (tag === "configured") {
        return theme_js_1.theme.accent(tag);
    }
    if (tag === "missing") {
        return theme_js_1.theme.error(tag);
    }
    if (tag.startsWith("fallback#")) {
        return theme_js_1.theme.warn(tag);
    }
    if (tag.startsWith("img-fallback#")) {
        return theme_js_1.theme.warn(tag);
    }
    if (tag.startsWith("alias:")) {
        return theme_js_1.theme.accentDim(tag);
    }
    return theme_js_1.theme.muted(tag);
};
exports.formatTag = formatTag;
const truncate = (value, max) => {
    if (value.length <= max) {
        return value;
    }
    if (max <= 3) {
        return value.slice(0, max);
    }
    return `${value.slice(0, max - 3)}...`;
};
exports.truncate = truncate;
