"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSenderLabel = resolveSenderLabel;
exports.listSenderLabelCandidates = listSenderLabelCandidates;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeSenderLabelParams(params) {
    return {
        name: (0, string_coerce_js_1.normalizeOptionalString)(params.name),
        username: (0, string_coerce_js_1.normalizeOptionalString)(params.username),
        tag: (0, string_coerce_js_1.normalizeOptionalString)(params.tag),
        e164: (0, string_coerce_js_1.normalizeOptionalString)(params.e164),
        id: (0, string_coerce_js_1.normalizeOptionalString)(params.id),
    };
}
function resolveSenderLabel(params) {
    const { name, username, tag, e164, id } = normalizeSenderLabelParams(params);
    const display = name ?? username ?? tag ?? "";
    const idPart = e164 ?? id ?? "";
    if (display && idPart && display !== idPart) {
        return `${display} (${idPart})`;
    }
    return display || idPart || null;
}
function listSenderLabelCandidates(params) {
    const candidates = new Set();
    const { name, username, tag, e164, id } = normalizeSenderLabelParams(params);
    if (name) {
        candidates.add(name);
    }
    if (username) {
        candidates.add(username);
    }
    if (tag) {
        candidates.add(tag);
    }
    if (e164) {
        candidates.add(e164);
    }
    if (id) {
        candidates.add(id);
    }
    const resolved = resolveSenderLabel(params);
    if (resolved) {
        candidates.add(resolved);
    }
    return Array.from(candidates);
}
