"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveShellEnvExpectedKeys = resolveShellEnvExpectedKeys;
const channel_env_vars_js_1 = require("../secrets/channel-env-vars.js");
const provider_env_vars_js_1 = require("../secrets/provider-env-vars.js");
const CORE_SHELL_ENV_EXPECTED_KEYS = ["OPENCLAW_GATEWAY_TOKEN", "OPENCLAW_GATEWAY_PASSWORD"];
function resolveShellEnvExpectedKeys(env) {
    return [
        ...new Set([
            ...(0, provider_env_vars_js_1.listKnownProviderAuthEnvVarNames)({ env }),
            ...(0, channel_env_vars_js_1.listKnownChannelEnvVarNames)({ env }),
            ...CORE_SHELL_ENV_EXPECTED_KEYS,
        ]),
    ];
}
