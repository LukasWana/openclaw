"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createQuietRuntime = createQuietRuntime;
exports.requireValidConfigFileSnapshot = requireValidConfigFileSnapshot;
exports.requireValidConfig = requireValidConfig;
const config_validation_js_1 = require("./config-validation.js");
function createQuietRuntime(runtime) {
    return { ...runtime, log: () => { } };
}
async function requireValidConfigFileSnapshot(runtime) {
    return await (0, config_validation_js_1.requireValidConfigFileSnapshot)(runtime);
}
async function requireValidConfig(runtime) {
    return await (0, config_validation_js_1.requireValidConfigSnapshot)(runtime);
}
