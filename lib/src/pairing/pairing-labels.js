"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePairingIdLabel = resolvePairingIdLabel;
const pairing_js_1 = require("../channels/plugins/pairing.js");
function resolvePairingIdLabel(channel) {
    return (0, pairing_js_1.getPairingAdapter)(channel)?.idLabel ?? "userId";
}
