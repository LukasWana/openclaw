"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerLegacyContextEngine = registerLegacyContextEngine;
const legacy_js_1 = require("./legacy.js");
const registry_js_1 = require("./registry.js");
function registerLegacyContextEngine() {
    (0, registry_js_1.registerContextEngineForOwner)("legacy", async () => new legacy_js_1.LegacyContextEngine(), "core", {
        allowSameOwnerRefresh: true,
    });
}
