"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isMcpConfigRecord = isMcpConfigRecord;
exports.toMcpStringRecord = toMcpStringRecord;
exports.toMcpStringArray = toMcpStringArray;
function isMcpConfigRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}
function toMcpStringRecord(value, options) {
    if (!isMcpConfigRecord(value)) {
        return undefined;
    }
    const entries = Object.entries(value)
        .map(([key, entry]) => {
        if (typeof entry === "string") {
            return [key, entry];
        }
        if (typeof entry === "number" || typeof entry === "boolean") {
            return [key, String(entry)];
        }
        options?.onDroppedEntry?.(key, entry);
        return null;
    })
        .filter((entry) => entry !== null);
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}
function toMcpStringArray(value) {
    if (!Array.isArray(value)) {
        return undefined;
    }
    const entries = value.filter((entry) => typeof entry === "string");
    return entries.length > 0 ? entries : [];
}
