"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isRestartEnabled = exports.isCommandFlagEnabled = void 0;
exports.resolveNativeSkillsEnabled = resolveNativeSkillsEnabled;
exports.resolveNativeCommandsEnabled = resolveNativeCommandsEnabled;
exports.isNativeCommandsExplicitlyDisabled = isNativeCommandsExplicitlyDisabled;
const index_js_1 = require("../channels/plugins/index.js");
var commands_flags_js_1 = require("./commands.flags.js");
Object.defineProperty(exports, "isCommandFlagEnabled", { enumerable: true, get: function () { return commands_flags_js_1.isCommandFlagEnabled; } });
Object.defineProperty(exports, "isRestartEnabled", { enumerable: true, get: function () { return commands_flags_js_1.isRestartEnabled; } });
function resolveAutoDefault(providerId, kind) {
    const id = (0, index_js_1.normalizeChannelId)(providerId);
    if (!id) {
        return false;
    }
    const plugin = (0, index_js_1.getChannelPlugin)(id);
    if (!plugin) {
        return false;
    }
    if (kind === "native") {
        return plugin.commands?.nativeCommandsAutoEnabled === true;
    }
    return plugin.commands?.nativeSkillsAutoEnabled === true;
}
function resolveNativeSkillsEnabled(params) {
    return resolveNativeCommandSetting({ ...params, kind: "nativeSkills" });
}
function resolveNativeCommandsEnabled(params) {
    return resolveNativeCommandSetting({ ...params, kind: "native" });
}
function resolveNativeCommandSetting(params) {
    const { providerId, providerSetting, globalSetting, kind = "native" } = params;
    const setting = providerSetting === undefined ? globalSetting : providerSetting;
    if (setting === true) {
        return true;
    }
    if (setting === false) {
        return false;
    }
    return resolveAutoDefault(providerId, kind);
}
function isNativeCommandsExplicitlyDisabled(params) {
    const { providerSetting, globalSetting } = params;
    if (providerSetting === false) {
        return true;
    }
    if (providerSetting === undefined) {
        return globalSetting === false;
    }
    return false;
}
