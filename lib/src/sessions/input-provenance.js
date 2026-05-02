"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.INPUT_PROVENANCE_KIND_VALUES = void 0;
exports.normalizeInputProvenance = normalizeInputProvenance;
exports.applyInputProvenanceToUserMessage = applyInputProvenanceToUserMessage;
exports.isInterSessionInputProvenance = isInterSessionInputProvenance;
exports.hasInterSessionUserProvenance = hasInterSessionUserProvenance;
const string_coerce_js_1 = require("../shared/string-coerce.js");
exports.INPUT_PROVENANCE_KIND_VALUES = [
    "external_user",
    "inter_session",
    "internal_system",
];
function isInputProvenanceKind(value) {
    return (typeof value === "string" && exports.INPUT_PROVENANCE_KIND_VALUES.includes(value));
}
function normalizeInputProvenance(value) {
    if (!value || typeof value !== "object") {
        return undefined;
    }
    const record = value;
    if (!isInputProvenanceKind(record.kind)) {
        return undefined;
    }
    return {
        kind: record.kind,
        originSessionId: (0, string_coerce_js_1.normalizeOptionalString)(record.originSessionId),
        sourceSessionKey: (0, string_coerce_js_1.normalizeOptionalString)(record.sourceSessionKey),
        sourceChannel: (0, string_coerce_js_1.normalizeOptionalString)(record.sourceChannel),
        sourceTool: (0, string_coerce_js_1.normalizeOptionalString)(record.sourceTool),
    };
}
function applyInputProvenanceToUserMessage(message, inputProvenance) {
    if (!inputProvenance) {
        return message;
    }
    if (message.role !== "user") {
        return message;
    }
    const existing = normalizeInputProvenance(message.provenance);
    if (existing) {
        return message;
    }
    return {
        ...message,
        provenance: inputProvenance,
    };
}
function isInterSessionInputProvenance(value) {
    return normalizeInputProvenance(value)?.kind === "inter_session";
}
function hasInterSessionUserProvenance(message) {
    if (!message || message.role !== "user") {
        return false;
    }
    return isInterSessionInputProvenance(message.provenance);
}
