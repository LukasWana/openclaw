"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyMergePatch = applyMergePatch;
const plain_object_js_1 = require("../infra/plain-object.js");
const prototype_keys_js_1 = require("./prototype-keys.js");
function isObjectWithStringId(value) {
    if (!(0, plain_object_js_1.isPlainObject)(value)) {
        return false;
    }
    return typeof value.id === "string" && value.id.length > 0;
}
/**
 * Merge arrays of object-like entries keyed by `id`.
 *
 * Contract:
 * - Base array must be fully id-keyed; otherwise return undefined (caller should replace).
 * - Patch entries with valid id merge by id (or append when the id is new).
 * - Patch entries without valid id append as-is, avoiding destructive full-array replacement.
 */
function mergeObjectArraysById(base, patch, options) {
    if (!base.every(isObjectWithStringId)) {
        return undefined;
    }
    const merged = [...base];
    const indexById = new Map();
    for (const [index, entry] of merged.entries()) {
        if (!isObjectWithStringId(entry)) {
            return undefined;
        }
        indexById.set(entry.id, index);
    }
    for (const patchEntry of patch) {
        if (!isObjectWithStringId(patchEntry)) {
            merged.push(structuredClone(patchEntry));
            continue;
        }
        const existingIndex = indexById.get(patchEntry.id);
        if (existingIndex === undefined) {
            merged.push(structuredClone(patchEntry));
            indexById.set(patchEntry.id, merged.length - 1);
            continue;
        }
        merged[existingIndex] = applyMergePatch(merged[existingIndex], patchEntry, options);
    }
    return merged;
}
function applyMergePatch(base, patch, options = {}) {
    if (!(0, plain_object_js_1.isPlainObject)(patch)) {
        return patch;
    }
    const result = (0, plain_object_js_1.isPlainObject)(base) ? { ...base } : {};
    for (const [key, value] of Object.entries(patch)) {
        if ((0, prototype_keys_js_1.isBlockedObjectKey)(key)) {
            continue;
        }
        if (value === null) {
            delete result[key];
            continue;
        }
        if (options.mergeObjectArraysById && Array.isArray(result[key]) && Array.isArray(value)) {
            const mergedArray = mergeObjectArraysById(result[key], value, options);
            if (mergedArray) {
                result[key] = mergedArray;
                continue;
            }
        }
        if ((0, plain_object_js_1.isPlainObject)(value)) {
            const baseValue = result[key];
            result[key] = applyMergePatch((0, plain_object_js_1.isPlainObject)(baseValue) ? baseValue : {}, value, options);
            continue;
        }
        result[key] = value;
    }
    return result;
}
