"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRuntimeConfig = createRuntimeConfig;
const config_js_1 = require("../../config/config.js");
function createRuntimeConfig() {
    return {
        loadConfig: config_js_1.loadConfig,
        writeConfigFile: config_js_1.writeConfigFile,
    };
}
