"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createOutboundSendDeps = createOutboundSendDeps;
const outbound_send_mapping_js_1 = require("./outbound-send-mapping.js");
function createOutboundSendDeps(deps) {
    return (0, outbound_send_mapping_js_1.createOutboundSendDepsFromCliSource)(deps);
}
