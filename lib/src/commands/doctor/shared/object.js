"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.asObjectRecord = asObjectRecord;
function asObjectRecord(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return null;
    }
    return value;
}
