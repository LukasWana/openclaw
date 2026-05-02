"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveConfigWriteDeniedText = resolveConfigWriteDeniedText;
const config_writes_js_1 = require("../../channels/plugins/config-writes.js");
function resolveConfigWriteDeniedText(params) {
    const writeAuth = (0, config_writes_js_1.authorizeConfigWrite)({
        cfg: params.cfg,
        origin: { channelId: params.channelId, accountId: params.accountId },
        target: params.target,
        allowBypass: (0, config_writes_js_1.canBypassConfigWritePolicy)({
            channel: params.channel ?? "",
            gatewayClientScopes: params.gatewayClientScopes,
        }),
    });
    if (writeAuth.allowed) {
        return null;
    }
    return (0, config_writes_js_1.formatConfigWriteDeniedMessage)({
        result: writeAuth,
        fallbackChannelId: params.channelId,
    });
}
