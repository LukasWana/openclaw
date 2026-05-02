"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizePluginIdScope = normalizePluginIdScope;
exports.hasExplicitPluginIdScope = hasExplicitPluginIdScope;
exports.hasNonEmptyPluginIdScope = hasNonEmptyPluginIdScope;
exports.createPluginIdScopeSet = createPluginIdScopeSet;
exports.serializePluginIdScope = serializePluginIdScope;
function normalizePluginIdScope(ids) {
    if (ids === undefined) {
        return undefined;
    }
    return Array.from(new Set(ids
        .filter((id) => typeof id === "string")
        .map((id) => id.trim())
        .filter(Boolean))).toSorted();
}
function hasExplicitPluginIdScope(ids) {
    return ids !== undefined;
}
function hasNonEmptyPluginIdScope(ids) {
    return ids !== undefined && ids.length > 0;
}
function createPluginIdScopeSet(ids) {
    if (ids === undefined) {
        return null;
    }
    return new Set(ids);
}
function serializePluginIdScope(ids) {
    return ids === undefined ? "__unscoped__" : JSON.stringify(ids);
}
