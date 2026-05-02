"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeNetworkMode = normalizeNetworkMode;
exports.getBlockedNetworkModeReason = getBlockedNetworkModeReason;
exports.isDangerousNetworkMode = isDangerousNetworkMode;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function normalizeNetworkMode(network) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(network);
    return normalized || undefined;
}
function getBlockedNetworkModeReason(params) {
    const normalized = normalizeNetworkMode(params.network);
    if (!normalized) {
        return null;
    }
    if (normalized === "host") {
        return "host";
    }
    if (normalized.startsWith("container:") && params.allowContainerNamespaceJoin !== true) {
        return "container_namespace_join";
    }
    return null;
}
function isDangerousNetworkMode(network) {
    const normalized = normalizeNetworkMode(network);
    return normalized === "host" || normalized?.startsWith("container:") === true;
}
