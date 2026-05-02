"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyAccountName = applyAccountName;
exports.applyChannelAccountConfig = applyChannelAccountConfig;
const index_js_1 = require("../../channels/plugins/index.js");
const session_key_js_1 = require("../../routing/session-key.js");
function applyAccountName(params) {
    const accountId = (0, session_key_js_1.normalizeAccountId)(params.accountId);
    const plugin = params.plugin ?? (0, index_js_1.getChannelPlugin)(params.channel);
    const apply = plugin?.setup?.applyAccountName;
    return apply ? apply({ cfg: params.cfg, accountId, name: params.name }) : params.cfg;
}
function applyChannelAccountConfig(params) {
    const accountId = (0, session_key_js_1.normalizeAccountId)(params.accountId);
    const plugin = params.plugin ?? (0, index_js_1.getChannelPlugin)(params.channel);
    const apply = plugin?.setup?.applyAccountConfig;
    if (!apply) {
        return params.cfg;
    }
    return apply({ cfg: params.cfg, accountId, input: params.input });
}
