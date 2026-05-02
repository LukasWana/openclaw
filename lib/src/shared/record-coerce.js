"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.asRecord = asRecord;
exports.readStringField = readStringField;
exports.asOptionalRecord = asOptionalRecord;
exports.asNullableRecord = asNullableRecord;
exports.asOptionalObjectRecord = asOptionalObjectRecord;
exports.asNullableObjectRecord = asNullableObjectRecord;
// Keep this local so browser bundles do not pull in src/utils.ts and its Node-only side effects.
function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}
function asRecord(value) {
    return typeof value === "object" && value !== null ? value : {};
}
function readStringField(record, key) {
    const value = record?.[key];
    return typeof value === "string" ? value : undefined;
}
function asOptionalRecord(value) {
    return isRecord(value) ? value : undefined;
}
function asNullableRecord(value) {
    return isRecord(value) ? value : null;
}
function asOptionalObjectRecord(value) {
    return value && typeof value === "object" ? value : undefined;
}
function asNullableObjectRecord(value) {
    return value && typeof value === "object" ? value : null;
}
