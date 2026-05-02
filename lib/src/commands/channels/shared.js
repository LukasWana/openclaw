"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.channelLabel = exports.requireValidConfigFileSnapshot = exports.requireValidConfigSnapshot = void 0;
exports.requireValidConfig = requireValidConfig;
exports.formatAccountLabel = formatAccountLabel;
exports.formatChannelAccountLabel = formatChannelAccountLabel;
exports.shouldUseWizard = shouldUseWizard;
const index_js_1 = require("../../channels/plugins/index.js");
const command_config_resolution_js_1 = require("../../cli/command-config-resolution.js");
const command_secret_targets_js_1 = require("../../cli/command-secret-targets.js");
const session_key_js_1 = require("../../routing/session-key.js");
const runtime_js_1 = require("../../runtime.js");
const config_validation_js_1 = require("../config-validation.js");
Object.defineProperty(exports, "requireValidConfigFileSnapshot", { enumerable: true, get: function () { return config_validation_js_1.requireValidConfigFileSnapshot; } });
Object.defineProperty(exports, "requireValidConfigSnapshot", { enumerable: true, get: function () { return config_validation_js_1.requireValidConfigSnapshot; } });
async function requireValidConfig(runtime = runtime_js_1.defaultRuntime, secretResolution) {
    const cfg = await (0, config_validation_js_1.requireValidConfigSnapshot)(runtime);
    if (!cfg) {
        return null;
    }
    const { effectiveConfig } = await (0, command_config_resolution_js_1.resolveCommandConfigWithSecrets)({
        config: cfg,
        commandName: secretResolution?.commandName ?? "channels",
        targetIds: (0, command_secret_targets_js_1.getChannelsCommandSecretTargetIds)(),
        mode: secretResolution?.mode,
        runtime,
    });
    return effectiveConfig;
}
function formatAccountLabel(params) {
    const base = params.accountId || session_key_js_1.DEFAULT_ACCOUNT_ID;
    if (params.name?.trim()) {
        return `${base} (${params.name.trim()})`;
    }
    return base;
}
const channelLabel = (channel) => {
    const plugin = (0, index_js_1.getChannelPlugin)(channel);
    return plugin?.meta.label ?? channel;
};
exports.channelLabel = channelLabel;
function formatChannelAccountLabel(params) {
    const channelText = (0, exports.channelLabel)(params.channel);
    const accountText = formatAccountLabel({
        accountId: params.accountId,
        name: params.name,
    });
    const styledChannel = params.channelStyle ? params.channelStyle(channelText) : channelText;
    const styledAccount = params.accountStyle ? params.accountStyle(accountText) : accountText;
    return `${styledChannel} ${styledAccount}`;
}
function shouldUseWizard(params) {
    return params?.hasFlags === false;
}
