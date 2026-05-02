"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeChannelMeta = normalizeChannelMeta;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function stripRequiredChannelMeta(meta) {
    const { id: _ignoredId, label: _ignoredLabel, selectionLabel: _ignoredSelectionLabel, docsPath: _ignoredDocsPath, blurb: _ignoredBlurb, ...rest } = meta ?? {};
    return rest;
}
function normalizeChannelMeta(params) {
    const next = params.meta ?? undefined;
    const existing = params.existing ?? undefined;
    const label = (0, string_coerce_js_1.normalizeOptionalString)(next?.label) ??
        (0, string_coerce_js_1.normalizeOptionalString)(existing?.label) ??
        (0, string_coerce_js_1.normalizeOptionalString)(next?.selectionLabel) ??
        (0, string_coerce_js_1.normalizeOptionalString)(existing?.selectionLabel) ??
        params.id;
    const selectionLabel = (0, string_coerce_js_1.normalizeOptionalString)(next?.selectionLabel) ??
        (0, string_coerce_js_1.normalizeOptionalString)(existing?.selectionLabel) ??
        label;
    const docsPath = (0, string_coerce_js_1.normalizeOptionalString)(next?.docsPath) ??
        (0, string_coerce_js_1.normalizeOptionalString)(existing?.docsPath) ??
        `/channels/${params.id}`;
    const blurb = (0, string_coerce_js_1.normalizeOptionalString)(next?.blurb) ?? (0, string_coerce_js_1.normalizeOptionalString)(existing?.blurb) ?? "";
    return {
        ...stripRequiredChannelMeta(existing),
        ...stripRequiredChannelMeta(next),
        id: params.id,
        label,
        selectionLabel,
        docsPath,
        blurb,
    };
}
