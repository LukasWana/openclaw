"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerAcpCli = registerAcpCli;
const client_js_1 = require("../acp/client.js");
const server_js_1 = require("../acp/server.js");
const types_js_1 = require("../acp/types.js");
const runtime_js_1 = require("../runtime.js");
const links_js_1 = require("../terminal/links.js");
const theme_js_1 = require("../terminal/theme.js");
const command_options_js_1 = require("./command-options.js");
const gateway_secret_options_js_1 = require("./gateway-secret-options.js");
function registerAcpCli(program) {
    const acp = program.command("acp").description("Run an ACP bridge backed by the Gateway");
    acp
        .option("--url <url>", "Gateway WebSocket URL (defaults to gateway.remote.url when configured)")
        .option("--token <token>", "Gateway token (if required)")
        .option("--token-file <path>", "Read gateway token from file")
        .option("--password <password>", "Gateway password (if required)")
        .option("--password-file <path>", "Read gateway password from file")
        .option("--session <key>", "Default session key (e.g. agent:main:main)")
        .option("--session-label <label>", "Default session label to resolve")
        .option("--require-existing", "Fail if the session key/label does not exist", false)
        .option("--reset-session", "Reset the session key before first use", false)
        .option("--no-prefix-cwd", "Do not prefix prompts with the working directory", false)
        .option("--provenance <mode>", "ACP provenance mode: off, meta, or meta+receipt")
        .option("-v, --verbose", "Verbose logging to stderr", false)
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/acp", "docs.openclaw.ai/cli/acp")}\n`)
        .action(async (opts) => {
        try {
            const { gatewayToken, gatewayPassword } = (0, gateway_secret_options_js_1.resolveGatewayAuthOptions)(opts);
            const provenanceMode = (0, types_js_1.normalizeAcpProvenanceMode)(opts.provenance);
            if (opts.provenance && !provenanceMode) {
                throw new Error("Invalid --provenance value. Use off, meta, or meta+receipt.");
            }
            await (0, server_js_1.serveAcpGateway)({
                gatewayUrl: opts.url,
                gatewayToken,
                gatewayPassword,
                defaultSessionKey: opts.session,
                defaultSessionLabel: opts.sessionLabel,
                requireExistingSession: Boolean(opts.requireExisting),
                resetSession: Boolean(opts.resetSession),
                prefixCwd: !opts.noPrefixCwd,
                provenanceMode,
                verbose: Boolean(opts.verbose),
            });
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error(String(err));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
    acp
        .command("client")
        .description("Run an interactive ACP client against the local ACP bridge")
        .option("--cwd <dir>", "Working directory for the ACP session")
        .option("--server <command>", "ACP server command (default: openclaw)")
        .option("--server-args <args...>", "Extra arguments for the ACP server")
        .option("--server-verbose", "Enable verbose logging on the ACP server", false)
        .option("-v, --verbose", "Verbose client logging", false)
        .action(async (opts, command) => {
        const inheritedVerbose = (0, command_options_js_1.inheritOptionFromParent)(command, "verbose");
        try {
            await (0, client_js_1.runAcpClientInteractive)({
                cwd: opts.cwd,
                serverCommand: opts.server,
                serverArgs: opts.serverArgs,
                serverVerbose: Boolean(opts.serverVerbose),
                verbose: Boolean(opts.verbose || inheritedVerbose),
            });
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error(String(err));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
}
