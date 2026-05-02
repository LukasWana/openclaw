"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeConfigPaths = normalizeConfigPaths;
const utils_js_1 = require("../utils.js");
const PATH_VALUE_RE = /^~(?=$|[\\/])/;
const PATH_KEY_RE = /(dir|path|paths|file|root|workspace)$/i;
const PATH_LIST_KEYS = new Set(["paths", "pathPrepend"]);
function normalizeStringValue(key, value) {
    if (!PATH_VALUE_RE.test(value.trim())) {
        return value;
    }
    if (!key) {
        return value;
    }
    if (PATH_KEY_RE.test(key) || PATH_LIST_KEYS.has(key)) {
        return (0, utils_js_1.resolveUserPath)(value);
    }
    return value;
}
function normalizeAny(key, value) {
    if (typeof value === "string") {
        return normalizeStringValue(key, value);
    }
    if (Array.isArray(value)) {
        const normalizeChildren = Boolean(key && PATH_LIST_KEYS.has(key));
        return value.map((entry) => {
            if (typeof entry === "string") {
                return normalizeChildren ? normalizeStringValue(key, entry) : entry;
            }
            if (Array.isArray(entry)) {
                return normalizeAny(undefined, entry);
            }
            if ((0, utils_js_1.isPlainObject)(entry)) {
                return normalizeAny(undefined, entry);
            }
            return entry;
        });
    }
    if (!(0, utils_js_1.isPlainObject)(value)) {
        return value;
    }
    for (const [childKey, childValue] of Object.entries(value)) {
        const next = normalizeAny(childKey, childValue);
        if (next !== childValue) {
            value[childKey] = next;
        }
    }
    return value;
}
/**
 * Normalize "~" paths in path-ish config fields.
 *
 * Goal: accept `~/...` consistently across config file + env overrides, while
 * keeping the surface area small and predictable.
 */
function normalizeConfigPaths(cfg) {
    if (!cfg || typeof cfg !== "object") {
        return cfg;
    }
    normalizeAny(undefined, cfg);
    return cfg;
}
