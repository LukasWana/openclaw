"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasConnectedMobileNode = hasConnectedMobileNode;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function hasConnectedMobileNode(registry) {
    const connected = registry.listConnected();
    return connected.some((n) => {
        const platform = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(n.platform) ?? "";
        return (platform.startsWith("ios") || platform.startsWith("ipados") || platform.startsWith("android"));
    });
}
