"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isLocalBaseUrl = void 0;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const isLocalBaseUrl = (baseUrl) => {
    try {
        const url = new URL(baseUrl);
        const host = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(url.hostname);
        return (host === "localhost" ||
            host === "127.0.0.1" ||
            host === "0.0.0.0" ||
            host === "::1" ||
            host.endsWith(".local"));
    }
    catch {
        return false;
    }
};
exports.isLocalBaseUrl = isLocalBaseUrl;
