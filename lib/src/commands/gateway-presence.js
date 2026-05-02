"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pickGatewaySelfPresence = pickGatewaySelfPresence;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function pickGatewaySelfPresence(presence) {
    if (!Array.isArray(presence)) {
        return null;
    }
    const entries = presence;
    const self = entries.find((e) => e.mode === "gateway" && e.reason === "self") ??
        // Back-compat: older presence payloads only included a `text` line.
        entries.find((e) => typeof e.text === "string" && e.text.startsWith("Gateway:")) ??
        null;
    if (!self) {
        return null;
    }
    return {
        host: (0, string_coerce_js_1.readStringValue)(self.host),
        ip: (0, string_coerce_js_1.readStringValue)(self.ip),
        version: (0, string_coerce_js_1.readStringValue)(self.version),
        platform: (0, string_coerce_js_1.readStringValue)(self.platform),
    };
}
