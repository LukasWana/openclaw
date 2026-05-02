"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerNodeCli = registerNodeCli;
const config_js_1 = require("../../node-host/config.js");
const runner_js_1 = require("../../node-host/runner.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
const shared_js_1 = require("../daemon-cli/shared.js");
const help_format_js_1 = require("../help-format.js");
const daemon_js_1 = require("./daemon.js");
function parsePortWithFallback(value, fallback) {
    const parsed = (0, shared_js_1.parsePort)(value);
    return parsed ?? fallback;
}
function registerNodeCli(program) {
    const node = program
        .command("node")
        .description("Run and manage the headless node host service")
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)([
        [
            "openclaw node run --host 127.0.0.1 --port 18789",
            "Run the node host in the foreground.",
        ],
        ["openclaw node status", "Check node host service status."],
        ["openclaw node install", "Install the node host service."],
        ["openclaw node restart", "Restart the installed node host service."],
    ])}\n\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/node", "docs.openclaw.ai/cli/node")}\n`);
    node
        .command("run")
        .description("Run the headless node host (foreground)")
        .option("--host <host>", "Gateway host")
        .option("--port <port>", "Gateway port")
        .option("--tls", "Use TLS for the gateway connection", false)
        .option("--tls-fingerprint <sha256>", "Expected TLS certificate fingerprint (sha256)")
        .option("--node-id <id>", "Override node id (clears pairing token)")
        .option("--display-name <name>", "Override node display name")
        .action(async (opts) => {
        const existing = await (0, config_js_1.loadNodeHostConfig)();
        const host = (0, string_coerce_js_1.normalizeOptionalString)(opts.host) ||
            existing?.gateway?.host ||
            "127.0.0.1";
        const port = parsePortWithFallback(opts.port, existing?.gateway?.port ?? 18789);
        await (0, runner_js_1.runNodeHost)({
            gatewayHost: host,
            gatewayPort: port,
            gatewayTls: Boolean(opts.tls) || Boolean(opts.tlsFingerprint),
            gatewayTlsFingerprint: opts.tlsFingerprint,
            nodeId: opts.nodeId,
            displayName: opts.displayName,
        });
    });
    node
        .command("status")
        .description("Show node host status")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, daemon_js_1.runNodeDaemonStatus)(opts);
    });
    node
        .command("install")
        .description("Install the node host service (launchd/systemd/schtasks)")
        .option("--host <host>", "Gateway host")
        .option("--port <port>", "Gateway port")
        .option("--tls", "Use TLS for the gateway connection", false)
        .option("--tls-fingerprint <sha256>", "Expected TLS certificate fingerprint (sha256)")
        .option("--node-id <id>", "Override node id (clears pairing token)")
        .option("--display-name <name>", "Override node display name")
        .option("--runtime <runtime>", "Service runtime (node|bun). Default: node")
        .option("--force", "Reinstall/overwrite if already installed", false)
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, daemon_js_1.runNodeDaemonInstall)(opts);
    });
    node
        .command("uninstall")
        .description("Uninstall the node host service (launchd/systemd/schtasks)")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, daemon_js_1.runNodeDaemonUninstall)(opts);
    });
    node
        .command("stop")
        .description("Stop the node host service (launchd/systemd/schtasks)")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, daemon_js_1.runNodeDaemonStop)(opts);
    });
    node
        .command("restart")
        .description("Restart the node host service (launchd/systemd/schtasks)")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await (0, daemon_js_1.runNodeDaemonRestart)(opts);
    });
}
