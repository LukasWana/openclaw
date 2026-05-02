"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveActiveFallbackState = resolveActiveFallbackState;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function resolveActiveFallbackState(params) {
    const selected = (0, string_coerce_js_1.normalizeOptionalString)(params.state?.fallbackNoticeSelectedModel);
    const active = (0, string_coerce_js_1.normalizeOptionalString)(params.state?.fallbackNoticeActiveModel);
    const reason = (0, string_coerce_js_1.normalizeOptionalString)(params.state?.fallbackNoticeReason);
    const fallbackActive = params.selectedModelRef !== params.activeModelRef &&
        selected === params.selectedModelRef &&
        active === params.activeModelRef;
    return {
        active: fallbackActive,
        reason: fallbackActive ? reason : undefined,
    };
}
