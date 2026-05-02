"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.configureChannelAccessWithAllowlist = configureChannelAccessWithAllowlist;
const setup_group_access_js_1 = require("./setup-group-access.js");
async function configureChannelAccessWithAllowlist(params) {
    let next = params.cfg;
    const accessConfig = await (0, setup_group_access_js_1.promptChannelAccessConfig)({
        prompter: params.prompter,
        label: params.label,
        currentPolicy: params.currentPolicy,
        currentEntries: params.currentEntries,
        placeholder: params.placeholder,
        updatePrompt: params.updatePrompt,
        skipAllowlistEntries: params.skipAllowlistEntries,
    });
    if (!accessConfig) {
        return next;
    }
    if (accessConfig.policy !== "allowlist") {
        return params.setPolicy(next, accessConfig.policy);
    }
    if (params.skipAllowlistEntries || !params.resolveAllowlist || !params.applyAllowlist) {
        return params.setPolicy(next, "allowlist");
    }
    const resolved = await params.resolveAllowlist({
        cfg: next,
        entries: accessConfig.entries,
    });
    next = params.setPolicy(next, "allowlist");
    return params.applyAllowlist({
        cfg: next,
        resolved,
    });
}
