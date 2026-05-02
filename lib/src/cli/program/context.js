"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createProgramContext = createProgramContext;
const version_js_1 = require("../../version.js");
const channel_options_js_1 = require("../channel-options.js");
function createProgramContext() {
    let cachedChannelOptions;
    const getChannelOptions = () => {
        if (cachedChannelOptions === undefined) {
            cachedChannelOptions = (0, channel_options_js_1.resolveCliChannelOptions)();
        }
        return cachedChannelOptions;
    };
    return {
        programVersion: version_js_1.VERSION,
        get channelOptions() {
            return getChannelOptions();
        },
        get messageChannelOptions() {
            return getChannelOptions().join("|");
        },
        get agentChannelOptions() {
            return ["last", ...getChannelOptions()].join("|");
        },
    };
}
