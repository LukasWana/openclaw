"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inspectReadOnlyChannelAccount = inspectReadOnlyChannelAccount;
const bundled_js_1 = require("./plugins/bundled.js");
const registry_js_1 = require("./plugins/registry.js");
async function inspectReadOnlyChannelAccount(params) {
    const inspectAccount = (0, registry_js_1.getLoadedChannelPlugin)(params.channelId)?.config.inspectAccount ??
        (0, bundled_js_1.getBundledChannelAccountInspector)(params.channelId);
    if (!inspectAccount) {
        return null;
    }
    return (await Promise.resolve(inspectAccount(params.cfg, params.accountId)));
}
