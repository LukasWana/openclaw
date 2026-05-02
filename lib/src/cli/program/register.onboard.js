"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerOnboardCommand = registerOnboardCommand;
const auth_choice_options_js_1 = require("../../commands/auth-choice-options.js");
const onboard_core_auth_flags_js_1 = require("../../commands/onboard-core-auth-flags.js");
const onboard_js_1 = require("../../commands/onboard.js");
const provider_auth_choices_js_1 = require("../../plugins/provider-auth-choices.js");
const runtime_js_1 = require("../../runtime.js");
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
const cli_utils_js_1 = require("../cli-utils.js");
function resolveInstallDaemonFlag(command, opts) {
    if (!command || typeof command !== "object") {
        return undefined;
    }
    const getOptionValueSource = "getOptionValueSource" in command ? command.getOptionValueSource : undefined;
    if (typeof getOptionValueSource !== "function") {
        return undefined;
    }
    // Commander doesn't support option conflicts natively; keep original behavior.
    // If --skip-daemon is explicitly passed, it wins.
    if (getOptionValueSource.call(command, "skipDaemon") === "cli") {
        return false;
    }
    if (getOptionValueSource.call(command, "installDaemon") === "cli") {
        return Boolean(opts.installDaemon);
    }
    return undefined;
}
const AUTH_CHOICE_HELP = (0, auth_choice_options_js_1.formatAuthChoiceChoicesForCli)({
    includeLegacyAliases: true,
    includeSkip: true,
});
const ONBOARD_AUTH_FLAGS = [
    ...onboard_core_auth_flags_js_1.CORE_ONBOARD_AUTH_FLAGS,
    ...(0, provider_auth_choices_js_1.resolveManifestProviderOnboardAuthFlags)(),
];
function pickOnboardProviderAuthOptionValues(opts) {
    return Object.fromEntries(ONBOARD_AUTH_FLAGS.map((flag) => [flag.optionKey, opts[flag.optionKey]]));
}
function registerOnboardCommand(program) {
    const command = program
        .command("onboard")
        .description("Interactive onboarding for the gateway, workspace, and skills")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/onboard", "docs.openclaw.ai/cli/onboard")}\n`)
        .option("--workspace <dir>", "Agent workspace directory (default: ~/.openclaw/workspace)")
        .option("--reset", "Reset config + credentials + sessions before running onboard (workspace only with --reset-scope full)")
        .option("--reset-scope <scope>", "Reset scope: config|config+creds+sessions|full")
        .option("--non-interactive", "Run without prompts", false)
        .option("--accept-risk", "Acknowledge that agents are powerful and full system access is risky (required for --non-interactive)", false)
        .option("--flow <flow>", "Onboard flow: quickstart|advanced|manual")
        .option("--mode <mode>", "Onboard mode: local|remote")
        .option("--auth-choice <choice>", `Auth: ${AUTH_CHOICE_HELP}`)
        .option("--token-provider <id>", "Token provider id (non-interactive; used with --auth-choice token)")
        .option("--token <token>", "Token value (non-interactive; used with --auth-choice token)")
        .option("--token-profile-id <id>", "Auth profile id (non-interactive; default: <provider>:manual)")
        .option("--token-expires-in <duration>", "Optional token expiry duration (e.g. 365d, 12h)")
        .option("--secret-input-mode <mode>", "API key persistence mode: plaintext|ref (default: plaintext)")
        .option("--cloudflare-ai-gateway-account-id <id>", "Cloudflare Account ID")
        .option("--cloudflare-ai-gateway-gateway-id <id>", "Cloudflare AI Gateway ID");
    for (const providerFlag of ONBOARD_AUTH_FLAGS) {
        command.option(providerFlag.cliOption, providerFlag.description);
    }
    command
        .option("--custom-base-url <url>", "Custom provider base URL")
        .option("--custom-api-key <key>", "Custom provider API key (optional)")
        .option("--custom-model-id <id>", "Custom provider model ID")
        .option("--custom-provider-id <id>", "Custom provider ID (optional; auto-derived by default)")
        .option("--custom-compatibility <mode>", "Custom provider API compatibility: openai|anthropic (default: openai)")
        .option("--gateway-port <port>", "Gateway port")
        .option("--gateway-bind <mode>", "Gateway bind: loopback|tailnet|lan|auto|custom")
        .option("--gateway-auth <mode>", "Gateway auth: token|password")
        .option("--gateway-token <token>", "Gateway token (token auth)")
        .option("--gateway-token-ref-env <name>", "Gateway token SecretRef env var name (token auth; e.g. OPENCLAW_GATEWAY_TOKEN)")
        .option("--gateway-password <password>", "Gateway password (password auth)")
        .option("--remote-url <url>", "Remote Gateway WebSocket URL")
        .option("--remote-token <token>", "Remote Gateway token (optional)")
        .option("--tailscale <mode>", "Tailscale: off|serve|funnel")
        .option("--tailscale-reset-on-exit", "Reset tailscale serve/funnel on exit")
        .option("--install-daemon", "Install gateway service")
        .option("--no-install-daemon", "Skip gateway service install")
        .option("--skip-daemon", "Skip gateway service install")
        .option("--daemon-runtime <runtime>", "Daemon runtime: node|bun")
        .option("--skip-channels", "Skip channel setup")
        .option("--skip-skills", "Skip skills setup")
        .option("--skip-search", "Skip search provider setup")
        .option("--skip-health", "Skip health check")
        .option("--skip-ui", "Skip Control UI/TUI prompts")
        .option("--node-manager <name>", "Node manager for skills: npm|pnpm|bun")
        .option("--json", "Output JSON summary", false);
    command.action(async (opts, commandRuntime) => {
        await (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, async () => {
            const installDaemon = resolveInstallDaemonFlag(commandRuntime, {
                installDaemon: Boolean(opts.installDaemon),
            });
            const gatewayPort = typeof opts.gatewayPort === "string" ? Number.parseInt(opts.gatewayPort, 10) : undefined;
            const providerAuthOptionValues = pickOnboardProviderAuthOptionValues(opts);
            await (0, onboard_js_1.setupWizardCommand)({
                workspace: opts.workspace,
                nonInteractive: Boolean(opts.nonInteractive),
                acceptRisk: Boolean(opts.acceptRisk),
                flow: opts.flow,
                mode: opts.mode,
                authChoice: opts.authChoice,
                tokenProvider: opts.tokenProvider,
                token: opts.token,
                tokenProfileId: opts.tokenProfileId,
                tokenExpiresIn: opts.tokenExpiresIn,
                secretInputMode: opts.secretInputMode,
                ...providerAuthOptionValues,
                cloudflareAiGatewayAccountId: opts.cloudflareAiGatewayAccountId,
                cloudflareAiGatewayGatewayId: opts.cloudflareAiGatewayGatewayId,
                customBaseUrl: opts.customBaseUrl,
                customApiKey: opts.customApiKey,
                customModelId: opts.customModelId,
                customProviderId: opts.customProviderId,
                customCompatibility: opts.customCompatibility,
                gatewayPort: typeof gatewayPort === "number" && Number.isFinite(gatewayPort)
                    ? gatewayPort
                    : undefined,
                gatewayBind: opts.gatewayBind,
                gatewayAuth: opts.gatewayAuth,
                gatewayToken: opts.gatewayToken,
                gatewayTokenRefEnv: opts.gatewayTokenRefEnv,
                gatewayPassword: opts.gatewayPassword,
                remoteUrl: opts.remoteUrl,
                remoteToken: opts.remoteToken,
                tailscale: opts.tailscale,
                tailscaleResetOnExit: Boolean(opts.tailscaleResetOnExit),
                reset: Boolean(opts.reset),
                resetScope: opts.resetScope,
                installDaemon,
                daemonRuntime: opts.daemonRuntime,
                skipChannels: Boolean(opts.skipChannels),
                skipSkills: Boolean(opts.skipSkills),
                skipSearch: Boolean(opts.skipSearch),
                skipHealth: Boolean(opts.skipHealth),
                skipUi: Boolean(opts.skipUi),
                nodeManager: opts.nodeManager,
                json: Boolean(opts.json),
            }, runtime_js_1.defaultRuntime);
        });
    });
}
