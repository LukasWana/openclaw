"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.onboardCommand = void 0;
exports.setupWizardCommand = setupWizardCommand;
const command_format_js_1 = require("../cli/command-format.js");
const config_js_1 = require("../config/config.js");
const runtime_guard_js_1 = require("../infra/runtime-guard.js");
const runtime_js_1 = require("../runtime.js");
const utils_js_1 = require("../utils.js");
const auth_choice_legacy_js_1 = require("./auth-choice-legacy.js");
const onboard_helpers_js_1 = require("./onboard-helpers.js");
const onboard_interactive_js_1 = require("./onboard-interactive.js");
const onboard_non_interactive_js_1 = require("./onboard-non-interactive.js");
const VALID_RESET_SCOPES = new Set(["config", "config+creds+sessions", "full"]);
async function setupWizardCommand(opts, runtime = runtime_js_1.defaultRuntime) {
    (0, runtime_guard_js_1.assertSupportedRuntime)(runtime);
    const originalAuthChoice = opts.authChoice;
    const normalizedAuthChoice = (0, auth_choice_legacy_js_1.normalizeLegacyOnboardAuthChoice)(originalAuthChoice, {
        env: process.env,
    });
    if (opts.nonInteractive && (0, auth_choice_legacy_js_1.isDeprecatedAuthChoice)(originalAuthChoice, { env: process.env })) {
        runtime.error((0, auth_choice_legacy_js_1.formatDeprecatedNonInteractiveAuthChoiceError)(originalAuthChoice, {
            env: process.env,
        }));
        runtime.exit(1);
        return;
    }
    if ((0, auth_choice_legacy_js_1.isDeprecatedAuthChoice)(originalAuthChoice, { env: process.env })) {
        runtime.log((0, auth_choice_legacy_js_1.resolveDeprecatedAuthChoiceReplacement)(originalAuthChoice, { env: process.env }).message);
    }
    const flow = opts.flow === "manual" ? "advanced" : opts.flow;
    const normalizedOpts = normalizedAuthChoice === opts.authChoice && flow === opts.flow
        ? opts
        : { ...opts, authChoice: normalizedAuthChoice, flow };
    if (normalizedOpts.secretInputMode &&
        normalizedOpts.secretInputMode !== "plaintext" && // pragma: allowlist secret
        normalizedOpts.secretInputMode !== "ref" // pragma: allowlist secret
    ) {
        runtime.error('Invalid --secret-input-mode. Use "plaintext" or "ref".');
        runtime.exit(1);
        return;
    }
    if (normalizedOpts.resetScope && !VALID_RESET_SCOPES.has(normalizedOpts.resetScope)) {
        runtime.error('Invalid --reset-scope. Use "config", "config+creds+sessions", or "full".');
        runtime.exit(1);
        return;
    }
    if (normalizedOpts.nonInteractive && normalizedOpts.acceptRisk !== true) {
        runtime.error([
            "Non-interactive setup requires explicit risk acknowledgement.",
            "Read: https://docs.openclaw.ai/security",
            `Re-run with: ${(0, command_format_js_1.formatCliCommand)("openclaw onboard --non-interactive --accept-risk ...")}`,
        ].join("\n"));
        runtime.exit(1);
        return;
    }
    if (normalizedOpts.reset) {
        const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
        const baseConfig = snapshot.valid ? (snapshot.sourceConfig ?? snapshot.config) : {};
        const workspaceDefault = normalizedOpts.workspace ?? baseConfig.agents?.defaults?.workspace ?? onboard_helpers_js_1.DEFAULT_WORKSPACE;
        const resetScope = normalizedOpts.resetScope ?? "config+creds+sessions";
        await (0, onboard_helpers_js_1.handleReset)(resetScope, (0, utils_js_1.resolveUserPath)(workspaceDefault), runtime);
    }
    if (process.platform === "win32") {
        runtime.log([
            "Windows detected - OpenClaw runs great on WSL2!",
            "Native Windows might be trickier.",
            "Quick setup: wsl --install (one command, one reboot)",
            "Guide: https://docs.openclaw.ai/windows",
        ].join("\n"));
    }
    if (normalizedOpts.nonInteractive) {
        await (0, onboard_non_interactive_js_1.runNonInteractiveSetup)(normalizedOpts, runtime);
        return;
    }
    await (0, onboard_interactive_js_1.runInteractiveSetup)(normalizedOpts, runtime);
}
exports.onboardCommand = setupWizardCommand;
