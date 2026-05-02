"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toPluginInteractiveRegistryKey = toPluginInteractiveRegistryKey;
exports.normalizePluginInteractiveNamespace = normalizePluginInteractiveNamespace;
exports.validatePluginInteractiveNamespace = validatePluginInteractiveNamespace;
exports.resolvePluginInteractiveMatch = resolvePluginInteractiveMatch;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function toPluginInteractiveRegistryKey(channel, namespace) {
    return `${(0, string_coerce_js_1.normalizeOptionalLowercaseString)(channel) ?? ""}:${namespace.trim()}`;
}
function normalizePluginInteractiveNamespace(namespace) {
    return namespace.trim();
}
function validatePluginInteractiveNamespace(namespace) {
    if (!namespace.trim()) {
        return "Interactive handler namespace cannot be empty";
    }
    if (!/^[A-Za-z0-9._-]+$/.test(namespace.trim())) {
        return "Interactive handler namespace must contain only letters, numbers, dots, underscores, and hyphens";
    }
    return null;
}
function resolvePluginInteractiveMatch(params) {
    const trimmedData = params.data.trim();
    if (!trimmedData) {
        return null;
    }
    const separatorIndex = trimmedData.indexOf(":");
    const namespace = separatorIndex >= 0
        ? trimmedData.slice(0, separatorIndex)
        : normalizePluginInteractiveNamespace(trimmedData);
    const registration = params.interactiveHandlers.get(toPluginInteractiveRegistryKey(params.channel, namespace));
    if (!registration) {
        return null;
    }
    return {
        registration,
        namespace,
        payload: separatorIndex >= 0 ? trimmedData.slice(separatorIndex + 1) : "",
    };
}
