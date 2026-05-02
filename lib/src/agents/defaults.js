"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_CONTEXT_TOKENS = exports.DEFAULT_MODEL = exports.DEFAULT_PROVIDER = void 0;
// Defaults for agent metadata when upstream does not supply them.
// Keep this aligned with the product-level latest-model baseline.
exports.DEFAULT_PROVIDER = "openai";
exports.DEFAULT_MODEL = "gpt-5.4";
// Conservative fallback used when model metadata is unavailable.
exports.DEFAULT_CONTEXT_TOKENS = 200000;
