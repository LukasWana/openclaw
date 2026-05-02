"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getChannelMessageAdapter = getChannelMessageAdapter;
const index_js_1 = require("../../channels/plugins/index.js");
const DEFAULT_ADAPTER = {
    supportsComponentsV2: false,
};
function getChannelMessageAdapter(channel) {
    const adapter = (0, index_js_1.getChannelPlugin)(channel)?.messaging?.buildCrossContextComponents;
    if (adapter) {
        return {
            supportsComponentsV2: true,
            buildCrossContextComponents: adapter,
        };
    }
    return DEFAULT_ADAPTER;
}
