"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getConfigOverrides = getConfigOverrides;
exports.resetConfigOverrides = resetConfigOverrides;
exports.setConfigOverride = setConfigOverride;
exports.unsetConfigOverride = unsetConfigOverride;
exports.applyConfigOverrides = applyConfigOverrides;
const utils_js_1 = require("../utils.js");
const config_paths_js_1 = require("./config-paths.js");
const prototype_keys_js_1 = require("./prototype-keys.js");
let overrides = {};
function sanitizeOverrideValue(value, seen = new WeakSet()) {
    if (Array.isArray(value)) {
        return value.map((entry) => sanitizeOverrideValue(entry, seen));
    }
    if (!(0, utils_js_1.isPlainObject)(value)) {
        return value;
    }
    if (seen.has(value)) {
        return {};
    }
    seen.add(value);
    const sanitized = {};
    for (const [key, entry] of Object.entries(value)) {
        if (entry === undefined || (0, prototype_keys_js_1.isBlockedObjectKey)(key)) {
            continue;
        }
        sanitized[key] = sanitizeOverrideValue(entry, seen);
    }
    seen.delete(value);
    return sanitized;
}
function mergeOverrides(base, override) {
    if (!(0, utils_js_1.isPlainObject)(base) || !(0, utils_js_1.isPlainObject)(override)) {
        return override;
    }
    const next = { ...base };
    for (const [key, value] of Object.entries(override)) {
        if (value === undefined || (0, prototype_keys_js_1.isBlockedObjectKey)(key)) {
            continue;
        }
        next[key] = mergeOverrides(base[key], value);
    }
    return next;
}
function getConfigOverrides() {
    return overrides;
}
function resetConfigOverrides() {
    overrides = {};
}
function setConfigOverride(pathRaw, value) {
    const parsed = (0, config_paths_js_1.parseConfigPath)(pathRaw);
    if (!parsed.ok || !parsed.path) {
        return { ok: false, error: parsed.error ?? "Invalid path." };
    }
    (0, config_paths_js_1.setConfigValueAtPath)(overrides, parsed.path, sanitizeOverrideValue(value));
    return { ok: true };
}
function unsetConfigOverride(pathRaw) {
    const parsed = (0, config_paths_js_1.parseConfigPath)(pathRaw);
    if (!parsed.ok || !parsed.path) {
        return {
            ok: false,
            removed: false,
            error: parsed.error ?? "Invalid path.",
        };
    }
    const removed = (0, config_paths_js_1.unsetConfigValueAtPath)(overrides, parsed.path);
    return { ok: true, removed };
}
function applyConfigOverrides(cfg) {
    if (!overrides || Object.keys(overrides).length === 0) {
        return cfg;
    }
    return mergeOverrides(cfg, overrides);
}
