"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseClawHubPluginSpec = parseClawHubPluginSpec;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function parseClawHubPluginSpec(raw) {
    const trimmed = raw.trim();
    if (!(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed).startsWith("clawhub:")) {
        return null;
    }
    const spec = trimmed.slice("clawhub:".length).trim();
    if (!spec) {
        return null;
    }
    const atIndex = spec.lastIndexOf("@");
    if (atIndex <= 0 || atIndex >= spec.length - 1) {
        return { name: spec };
    }
    return {
        name: spec.slice(0, atIndex).trim(),
        version: spec.slice(atIndex + 1).trim() || undefined,
    };
}
