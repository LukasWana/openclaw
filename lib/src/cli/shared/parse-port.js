"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parsePort = parsePort;
const parse_finite_number_js_1 = require("../../infra/parse-finite-number.js");
function parsePort(raw) {
    if (raw === undefined || raw === null) {
        return null;
    }
    return (0, parse_finite_number_js_1.parseStrictPositiveInteger)(raw) ?? null;
}
