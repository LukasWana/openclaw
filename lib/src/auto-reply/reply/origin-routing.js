"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOriginMessageProvider = resolveOriginMessageProvider;
exports.resolveOriginMessageTo = resolveOriginMessageTo;
exports.resolveOriginAccountId = resolveOriginAccountId;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function resolveOriginMessageProvider(params) {
    return ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.originatingChannel) ??
        (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.provider));
}
function resolveOriginMessageTo(params) {
    return params.originatingTo ?? params.to;
}
function resolveOriginAccountId(params) {
    return params.originatingAccountId ?? params.accountId;
}
