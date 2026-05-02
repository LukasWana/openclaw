"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeMediaProviderId = normalizeMediaProviderId;
const provider_id_js_1 = require("../agents/provider-id.js");
function normalizeMediaProviderId(id) {
    const normalized = (0, provider_id_js_1.normalizeProviderId)(id);
    if (normalized === "gemini") {
        return "google";
    }
    return normalized;
}
