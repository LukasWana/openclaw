"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerTuiCli = registerTuiCli;
const runtime_js_1 = require("../runtime.js");
const links_js_1 = require("../terminal/links.js");
const theme_js_1 = require("../terminal/theme.js");
const tui_js_1 = require("../tui/tui.js");
const parse_timeout_js_1 = require("./parse-timeout.js");
function registerTuiCli(program) {
    program
        .command("tui")
        .description("Open a terminal UI connected to the Gateway")
        .option("--url <url>", "Gateway WebSocket URL (defaults to gateway.remote.url when configured)")
        .option("--token <token>", "Gateway token (if required)")
        .option("--password <password>", "Gateway password (if required)")
        .option("--session <key>", 'Session key (default: "main", or "global" when scope is global)')
        .option("--deliver", "Deliver assistant replies", false)
        .option("--thinking <level>", "Thinking level override")
        .option("--message <text>", "Send an initial message after connecting")
        .option("--timeout-ms <ms>", "Agent timeout in ms (defaults to agents.defaults.timeoutSeconds)")
        .option("--history-limit <n>", "History entries to load", "200")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/tui", "docs.openclaw.ai/cli/tui")}\n`)
        .action(async (opts) => {
        try {
            const timeoutMs = (0, parse_timeout_js_1.parseTimeoutMs)(opts.timeoutMs);
            if (opts.timeoutMs !== undefined && timeoutMs === undefined) {
                runtime_js_1.defaultRuntime.error(`warning: invalid --timeout-ms "${String(opts.timeoutMs)}"; ignoring`);
            }
            const historyLimit = Number.parseInt(String(opts.historyLimit ?? "200"), 10);
            await (0, tui_js_1.runTui)({
                url: opts.url,
                token: opts.token,
                password: opts.password,
                session: opts.session,
                deliver: Boolean(opts.deliver),
                thinking: opts.thinking,
                message: opts.message,
                timeoutMs,
                historyLimit: Number.isNaN(historyLimit) ? undefined : historyLimit,
            });
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error(String(err));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
}
