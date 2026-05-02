"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SYSTEM_MARK = void 0;
exports.hasSystemMark = hasSystemMark;
exports.prefixSystemMessage = prefixSystemMessage;
exports.SYSTEM_MARK = "⚙️";
function normalizeSystemText(value) {
    return value.trim();
}
function hasSystemMark(text) {
    return normalizeSystemText(text).startsWith(exports.SYSTEM_MARK);
}
function prefixSystemMessage(text) {
    const normalized = normalizeSystemText(text);
    if (!normalized) {
        return normalized;
    }
    if (hasSystemMark(normalized)) {
        return normalized;
    }
    return `${exports.SYSTEM_MARK} ${normalized}`;
}
