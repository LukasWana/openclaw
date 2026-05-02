"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.KILOCODE_DEFAULT_COST = exports.KILOCODE_DEFAULT_MAX_TOKENS = exports.KILOCODE_DEFAULT_CONTEXT_WINDOW = exports.KILOCODE_MODEL_CATALOG = exports.KILOCODE_DEFAULT_MODEL_NAME = exports.KILOCODE_DEFAULT_MODEL_REF = exports.KILOCODE_DEFAULT_MODEL_ID = exports.KILOCODE_BASE_URL = void 0;
exports.KILOCODE_BASE_URL = "https://api.kilo.ai/api/gateway/";
exports.KILOCODE_DEFAULT_MODEL_ID = "kilo/auto";
exports.KILOCODE_DEFAULT_MODEL_REF = `kilocode/${exports.KILOCODE_DEFAULT_MODEL_ID}`;
exports.KILOCODE_DEFAULT_MODEL_NAME = "Kilo Auto";
/**
 * Static fallback catalog used by synchronous config surfaces and as the
 * discovery fallback when the gateway model endpoint is unavailable.
 */
exports.KILOCODE_MODEL_CATALOG = [
    {
        id: exports.KILOCODE_DEFAULT_MODEL_ID,
        name: exports.KILOCODE_DEFAULT_MODEL_NAME,
        reasoning: true,
        input: ["text", "image"],
        contextWindow: 1000000,
        maxTokens: 128000,
    },
];
exports.KILOCODE_DEFAULT_CONTEXT_WINDOW = 1000000;
exports.KILOCODE_DEFAULT_MAX_TOKENS = 128000;
exports.KILOCODE_DEFAULT_COST = {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
};
