"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveChannelConfigWrites = resolveChannelConfigWrites;
exports.authorizeConfigWrite = authorizeConfigWrite;
exports.resolveExplicitConfigWriteTarget = resolveExplicitConfigWriteTarget;
exports.resolveConfigWriteTargetFromPath = resolveConfigWriteTargetFromPath;
exports.canBypassConfigWritePolicy = canBypassConfigWritePolicy;
exports.formatConfigWriteDeniedMessage = formatConfigWriteDeniedMessage;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const config_write_policy_shared_js_1 = require("./config-write-policy-shared.js");
function isInternalConfigWriteMessageChannel(channel) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(channel) === "webchat";
}
function resolveChannelConfigWrites(params) {
    return (0, config_write_policy_shared_js_1.resolveChannelConfigWritesShared)(params);
}
function authorizeConfigWrite(params) {
    return (0, config_write_policy_shared_js_1.authorizeConfigWriteShared)(params);
}
function resolveExplicitConfigWriteTarget(scope) {
    return (0, config_write_policy_shared_js_1.resolveExplicitConfigWriteTargetShared)(scope);
}
function resolveConfigWriteTargetFromPath(path) {
    return (0, config_write_policy_shared_js_1.resolveConfigWriteTargetFromPathShared)({
        path,
        normalizeChannelId: (raw) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw),
    });
}
function canBypassConfigWritePolicy(params) {
    return (0, config_write_policy_shared_js_1.canBypassConfigWritePolicyShared)({
        ...params,
        isInternalMessageChannel: isInternalConfigWriteMessageChannel,
    });
}
function formatConfigWriteDeniedMessage(params) {
    return (0, config_write_policy_shared_js_1.formatConfigWriteDeniedMessageShared)(params);
}
