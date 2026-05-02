"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureContextEnginesInitialized = ensureContextEnginesInitialized;
const legacy_registration_js_1 = require("./legacy.registration.js");
/**
 * Ensures all built-in context engines are registered exactly once.
 *
 * The legacy engine is always registered as a safe fallback so that
 * `resolveContextEngine()` can resolve the default "legacy" slot without
 * callers needing to remember manual registration.
 *
 * Additional engines are registered by their own plugins via
 * `api.registerContextEngine()` during plugin load.
 */
let initialized = false;
function ensureContextEnginesInitialized() {
    if (initialized) {
        return;
    }
    initialized = true;
    // Always available – safe fallback for the "legacy" slot default.
    (0, legacy_registration_js_1.registerLegacyContextEngine)();
}
