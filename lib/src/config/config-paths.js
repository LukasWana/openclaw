"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseConfigPath = parseConfigPath;
exports.setConfigValueAtPath = setConfigValueAtPath;
exports.unsetConfigValueAtPath = unsetConfigValueAtPath;
exports.getConfigValueAtPath = getConfigValueAtPath;
const utils_js_1 = require("../utils.js");
const prototype_keys_js_1 = require("./prototype-keys.js");
function parseConfigPath(raw) {
    const trimmed = raw.trim();
    if (!trimmed) {
        return {
            ok: false,
            error: "Invalid path. Use dot notation (e.g. foo.bar).",
        };
    }
    const parts = trimmed.split(".").map((part) => part.trim());
    if (parts.some((part) => !part)) {
        return {
            ok: false,
            error: "Invalid path. Use dot notation (e.g. foo.bar).",
        };
    }
    if (parts.some((part) => (0, prototype_keys_js_1.isBlockedObjectKey)(part))) {
        return { ok: false, error: "Invalid path segment." };
    }
    return { ok: true, path: parts };
}
function setConfigValueAtPath(root, path, value) {
    let cursor = root;
    for (let idx = 0; idx < path.length - 1; idx += 1) {
        const key = path[idx];
        const next = cursor[key];
        if (!(0, utils_js_1.isPlainObject)(next)) {
            cursor[key] = {};
        }
        cursor = cursor[key];
    }
    cursor[path[path.length - 1]] = value;
}
function unsetConfigValueAtPath(root, path) {
    const stack = [];
    let cursor = root;
    for (let idx = 0; idx < path.length - 1; idx += 1) {
        const key = path[idx];
        const next = cursor[key];
        if (!(0, utils_js_1.isPlainObject)(next)) {
            return false;
        }
        stack.push({ node: cursor, key });
        cursor = next;
    }
    const leafKey = path[path.length - 1];
    if (!(leafKey in cursor)) {
        return false;
    }
    delete cursor[leafKey];
    for (let idx = stack.length - 1; idx >= 0; idx -= 1) {
        const { node, key } = stack[idx];
        const child = node[key];
        if ((0, utils_js_1.isPlainObject)(child) && Object.keys(child).length === 0) {
            delete node[key];
        }
        else {
            break;
        }
    }
    return true;
}
function getConfigValueAtPath(root, path) {
    let cursor = root;
    for (const key of path) {
        if (!(0, utils_js_1.isPlainObject)(cursor)) {
            return undefined;
        }
        cursor = cursor[key];
    }
    return cursor;
}
