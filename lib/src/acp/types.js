"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ACP_AGENT_INFO = exports.ACP_PROVENANCE_MODE_VALUES = void 0;
exports.normalizeAcpProvenanceMode = normalizeAcpProvenanceMode;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const version_js_1 = require("../version.js");
exports.ACP_PROVENANCE_MODE_VALUES = ["off", "meta", "meta+receipt"];
function normalizeAcpProvenanceMode(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (!normalized) {
        return undefined;
    }
    return exports.ACP_PROVENANCE_MODE_VALUES.includes(normalized)
        ? normalized
        : undefined;
}
exports.ACP_AGENT_INFO = {
    name: "openclaw-acp",
    title: "OpenClaw ACP Gateway",
    version: version_js_1.VERSION,
};
