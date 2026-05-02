"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isCommandFlagEnabled = isCommandFlagEnabled;
exports.isRestartEnabled = isRestartEnabled;
const plain_object_js_1 = require("../infra/plain-object.js");
function getOwnCommandFlagValue(config, key) {
    const { commands } = config ?? {};
    if (!(0, plain_object_js_1.isPlainObject)(commands) || !Object.hasOwn(commands, key)) {
        return undefined;
    }
    return commands[key];
}
function isCommandFlagEnabled(config, key) {
    return getOwnCommandFlagValue(config, key) === true;
}
function isRestartEnabled(config) {
    return getOwnCommandFlagValue(config, "restart") !== false;
}
