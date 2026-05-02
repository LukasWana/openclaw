"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runNonInteractiveRemoteSetup = runNonInteractiveRemoteSetup;
const command_format_js_1 = require("../../cli/command-format.js");
const config_js_1 = require("../../config/config.js");
const logging_js_1 = require("../../config/logging.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const onboard_helpers_js_1 = require("../onboard-helpers.js");
async function runNonInteractiveRemoteSetup(params) {
    const { opts, runtime, baseConfig, baseHash } = params;
    const mode = "remote";
    const remoteUrl = (0, string_coerce_js_1.normalizeOptionalString)(opts.remoteUrl);
    if (!remoteUrl) {
        runtime.error("Missing --remote-url for remote mode.");
        runtime.exit(1);
        return;
    }
    let nextConfig = {
        ...baseConfig,
        gateway: {
            ...baseConfig.gateway,
            mode: "remote",
            remote: {
                url: remoteUrl,
                token: (0, string_coerce_js_1.normalizeOptionalString)(opts.remoteToken),
            },
        },
    };
    nextConfig = (0, onboard_helpers_js_1.applyWizardMetadata)(nextConfig, { command: "onboard", mode });
    await (0, config_js_1.replaceConfigFile)({
        nextConfig,
        ...(baseHash !== undefined ? { baseHash } : {}),
    });
    (0, logging_js_1.logConfigUpdated)(runtime);
    const payload = {
        mode,
        remoteUrl,
        auth: opts.remoteToken ? "token" : "none",
    };
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, payload);
    }
    else {
        runtime.log(`Remote gateway: ${remoteUrl}`);
        runtime.log(`Auth: ${payload.auth}`);
        runtime.log(`Tip: run \`${(0, command_format_js_1.formatCliCommand)("openclaw configure --section web")}\` to store your Brave API key for web_search. Docs: https://docs.openclaw.ai/tools/web`);
    }
}
