"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parsePairingList = parsePairingList;
exports.parseNodeList = parseNodeList;
const record_coerce_js_1 = require("./record-coerce.js");
function parsePairingList(value) {
    const obj = (0, record_coerce_js_1.asRecord)(value);
    const pending = Array.isArray(obj.pending) ? obj.pending : [];
    const paired = Array.isArray(obj.paired) ? obj.paired : [];
    return { pending, paired };
}
function parseNodeList(value) {
    const obj = (0, record_coerce_js_1.asRecord)(value);
    return Array.isArray(obj.nodes) ? obj.nodes : [];
}
