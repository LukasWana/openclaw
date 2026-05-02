"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveProviderAuthLoginCommand = resolveProviderAuthLoginCommand;
exports.buildProviderAuthRecoveryHint = buildProviderAuthRecoveryHint;
const model_selection_js_1 = require("../agents/model-selection.js");
const command_format_js_1 = require("../cli/command-format.js");
const providers_runtime_js_1 = require("../plugins/providers.runtime.js");
function matchesProviderId(candidate, providerId) {
    const normalized = (0, model_selection_js_1.normalizeProviderId)(providerId);
    if (!normalized) {
        return false;
    }
    if ((0, model_selection_js_1.normalizeProviderId)(candidate.id) === normalized) {
        return true;
    }
    return (candidate.aliases ?? []).some((alias) => (0, model_selection_js_1.normalizeProviderId)(alias) === normalized);
}
function resolveProviderAuthLoginCommand(params) {
    const provider = (0, providers_runtime_js_1.resolvePluginProviders)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        mode: "setup",
    }).find((candidate) => matchesProviderId(candidate, params.provider));
    if (!provider || provider.auth.length === 0) {
        return undefined;
    }
    return (0, command_format_js_1.formatCliCommand)(`openclaw models auth login --provider ${provider.id}`);
}
function buildProviderAuthRecoveryHint(params) {
    const loginCommand = resolveProviderAuthLoginCommand(params);
    const parts = [];
    if (loginCommand) {
        parts.push(`Run \`${loginCommand}\``);
    }
    if (params.includeConfigure !== false) {
        parts.push(`\`${(0, command_format_js_1.formatCliCommand)("openclaw configure")}\``);
    }
    if (params.includeEnvVar) {
        parts.push("set an API key env var");
    }
    if (parts.length === 0) {
        return `Run \`${(0, command_format_js_1.formatCliCommand)("openclaw configure")}\`.`;
    }
    if (parts.length === 1) {
        return `${parts[0]}.`;
    }
    if (parts.length === 2) {
        return `${parts[0]} or ${parts[1]}.`;
    }
    return `${parts[0]}, ${parts[1]}, or ${parts[2]}.`;
}
