"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parsePairingList = exports.parseNodeList = void 0;
exports.formatPermissions = formatPermissions;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
var node_list_parse_js_1 = require("../../shared/node-list-parse.js");
Object.defineProperty(exports, "parseNodeList", { enumerable: true, get: function () { return node_list_parse_js_1.parseNodeList; } });
Object.defineProperty(exports, "parsePairingList", { enumerable: true, get: function () { return node_list_parse_js_1.parsePairingList; } });
function formatPermissions(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return null;
    }
    const entries = Object.entries(raw)
        .map(([key, value]) => [(0, string_coerce_js_1.normalizeStringifiedOptionalString)(key) ?? "", value === true])
        .filter(([key]) => key.length > 0)
        .toSorted((a, b) => a[0].localeCompare(b[0]));
    if (entries.length === 0) {
        return null;
    }
    const parts = entries.map(([key, granted]) => `${key}=${granted ? "yes" : "no"}`);
    return `[${parts.join(", ")}]`;
}
