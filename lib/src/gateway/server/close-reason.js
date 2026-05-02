"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.truncateCloseReason = truncateCloseReason;
const node_buffer_1 = require("node:buffer");
const CLOSE_REASON_MAX_BYTES = 120;
function truncateCloseReason(reason, maxBytes = CLOSE_REASON_MAX_BYTES) {
    if (!reason) {
        return "invalid handshake";
    }
    const buf = node_buffer_1.Buffer.from(reason);
    if (buf.length <= maxBytes) {
        return reason;
    }
    return buf.subarray(0, maxBytes).toString();
}
