"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveHookExternalContentSource = resolveHookExternalContentSource;
exports.mapHookExternalContentSource = mapHookExternalContentSource;
exports.isExternalHookSession = isExternalHookSession;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function resolveHookExternalContentSource(sessionKey) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionKey);
    if (normalized.startsWith("hook:gmail:")) {
        return "gmail";
    }
    if (normalized.startsWith("hook:webhook:") || normalized.startsWith("hook:")) {
        return "webhook";
    }
    return undefined;
}
function mapHookExternalContentSource(source) {
    return source === "gmail" ? "email" : "webhook";
}
function isExternalHookSession(sessionKey) {
    return resolveHookExternalContentSource(sessionKey) !== undefined;
}
