"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizeGoogleTurnOrdering = void 0;
exports.isGoogleModelApi = isGoogleModelApi;
const bootstrap_js_1 = require("./bootstrap.js");
Object.defineProperty(exports, "sanitizeGoogleTurnOrdering", { enumerable: true, get: function () { return bootstrap_js_1.sanitizeGoogleTurnOrdering; } });
function isGoogleModelApi(api) {
    return api === "google-gemini-cli" || api === "google-generative-ai";
}
