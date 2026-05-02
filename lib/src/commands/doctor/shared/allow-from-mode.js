"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAllowFromMode = resolveAllowFromMode;
const channel_capabilities_js_1 = require("../channel-capabilities.js");
function resolveAllowFromMode(channelName) {
    return (0, channel_capabilities_js_1.getDoctorChannelCapabilities)(channelName).dmAllowFromMode;
}
