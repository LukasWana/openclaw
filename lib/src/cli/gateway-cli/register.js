"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerGatewayCli = registerGatewayCli;
const runtime_js_1 = require("../../runtime.js");
const links_js_1 = require("../../terminal/links.js");
const theme_js_1 = require("../../terminal/theme.js");
const cli_utils_js_1 = require("../cli-utils.js");
const command_options_js_1 = require("../command-options.js");
const register_service_commands_js_1 = require("../daemon-cli/register-service-commands.js");
const help_format_js_1 = require("../help-format.js");
const progress_js_1 = require("../progress.js");
const call_js_1 = require("./call.js");
const discover_js_1 = require("./discover.js");
const run_js_1 = require("./run.js");
let configModulePromise;
let gatewayStatusModulePromise;
let gatewayHealthModulePromise;
let bonjourDiscoveryModulePromise;
let wideAreaDnsModulePromise;
let healthStyleModulePromise;
let usageFormatModulePromise;
function loadConfigModule() {
    configModulePromise ?? (configModulePromise = Promise.resolve().then(() => __importStar(require("../../config/read-best-effort-config.runtime.js"))));
    return configModulePromise;
}
function loadGatewayStatusModule() {
    gatewayStatusModulePromise ?? (gatewayStatusModulePromise = Promise.resolve().then(() => __importStar(require("../../commands/gateway-status.js"))));
    return gatewayStatusModulePromise;
}
function loadGatewayHealthModule() {
    gatewayHealthModulePromise ?? (gatewayHealthModulePromise = Promise.resolve().then(() => __importStar(require("../../commands/health.js"))));
    return gatewayHealthModulePromise;
}
function loadBonjourDiscoveryModule() {
    bonjourDiscoveryModulePromise ?? (bonjourDiscoveryModulePromise = Promise.resolve().then(() => __importStar(require("../../infra/bonjour-discovery.js"))));
    return bonjourDiscoveryModulePromise;
}
function loadWideAreaDnsModule() {
    wideAreaDnsModulePromise ?? (wideAreaDnsModulePromise = Promise.resolve().then(() => __importStar(require("../../infra/widearea-dns.js"))));
    return wideAreaDnsModulePromise;
}
function loadHealthStyleModule() {
    healthStyleModulePromise ?? (healthStyleModulePromise = Promise.resolve().then(() => __importStar(require("../../terminal/health-style.js"))));
    return healthStyleModulePromise;
}
function loadUsageFormatModule() {
    usageFormatModulePromise ?? (usageFormatModulePromise = Promise.resolve().then(() => __importStar(require("../../utils/usage-format.js"))));
    return usageFormatModulePromise;
}
function runGatewayCommand(action, label) {
    return (0, cli_utils_js_1.runCommandWithRuntime)(runtime_js_1.defaultRuntime, action, (err) => {
        const message = String(err);
        runtime_js_1.defaultRuntime.error(label ? `${label}: ${message}` : message);
        runtime_js_1.defaultRuntime.exit(1);
    });
}
function parseDaysOption(raw, fallback = 30) {
    if (typeof raw === "number" && Number.isFinite(raw)) {
        return Math.max(1, Math.floor(raw));
    }
    if (typeof raw === "string" && raw.trim() !== "") {
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) {
            return Math.max(1, Math.floor(parsed));
        }
    }
    return fallback;
}
function resolveGatewayRpcOptions(opts, command) {
    const parentToken = (0, command_options_js_1.inheritOptionFromParent)(command, "token");
    const parentPassword = (0, command_options_js_1.inheritOptionFromParent)(command, "password");
    return {
        ...opts,
        token: opts.token ?? parentToken,
        password: opts.password ?? parentPassword,
    };
}
async function renderCostUsageSummaryAsync(summary, days, rich) {
    const { formatTokenCount, formatUsd } = await loadUsageFormatModule();
    const totalCost = formatUsd(summary.totals.totalCost) ?? "$0.00";
    const totalTokens = formatTokenCount(summary.totals.totalTokens) ?? "0";
    const lines = [
        (0, theme_js_1.colorize)(rich, theme_js_1.theme.heading, `Usage cost (${days} days)`),
        `${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, "Total:")} ${totalCost} · ${totalTokens} tokens`,
    ];
    if (summary.totals.missingCostEntries > 0) {
        lines.push(`${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, "Missing entries:")} ${summary.totals.missingCostEntries}`);
    }
    const latest = summary.daily.at(-1);
    if (latest) {
        const latestCost = formatUsd(latest.totalCost) ?? "$0.00";
        const latestTokens = formatTokenCount(latest.totalTokens) ?? "0";
        lines.push(`${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, "Latest day:")} ${latest.date} · ${latestCost} · ${latestTokens} tokens`);
    }
    return lines;
}
function registerGatewayCli(program) {
    const gateway = (0, run_js_1.addGatewayRunCommand)(program
        .command("gateway")
        .description("Run, inspect, and query the WebSocket Gateway")
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)([
        ["openclaw gateway run", "Run the gateway in the foreground."],
        ["openclaw gateway status", "Show service status and probe reachability."],
        ["openclaw gateway discover", "Find local and wide-area gateway beacons."],
        ["openclaw gateway call health", "Call a gateway RPC method directly."],
    ])}\n\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/gateway", "docs.openclaw.ai/cli/gateway")}\n`));
    (0, run_js_1.addGatewayRunCommand)(gateway.command("run").description("Run the WebSocket Gateway (foreground)"));
    (0, register_service_commands_js_1.addGatewayServiceCommands)(gateway, {
        statusDescription: "Show gateway service status + probe the Gateway",
    });
    (0, call_js_1.gatewayCallOpts)(gateway
        .command("call")
        .description("Call a Gateway method")
        .argument("<method>", "Method name (health/status/system-presence/cron.*)")
        .option("--params <json>", "JSON object string for params", "{}")
        .action(async (method, opts, command) => {
        await runGatewayCommand(async () => {
            const rpcOpts = resolveGatewayRpcOptions(opts, command);
            const params = JSON.parse(String(opts.params ?? "{}"));
            const result = await (0, call_js_1.callGatewayCli)(method, rpcOpts, params);
            if (rpcOpts.json) {
                runtime_js_1.defaultRuntime.writeJson(result);
                return;
            }
            const rich = (0, theme_js_1.isRich)();
            runtime_js_1.defaultRuntime.log(`${(0, theme_js_1.colorize)(rich, theme_js_1.theme.heading, "Gateway call")}: ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, String(method))}`);
            runtime_js_1.defaultRuntime.writeJson(result);
        }, "Gateway call failed");
    }));
    (0, call_js_1.gatewayCallOpts)(gateway
        .command("usage-cost")
        .description("Fetch usage cost summary from session logs")
        .option("--days <days>", "Number of days to include", "30")
        .action(async (opts, command) => {
        await runGatewayCommand(async () => {
            const rpcOpts = resolveGatewayRpcOptions(opts, command);
            const days = parseDaysOption(opts.days);
            const result = await (0, call_js_1.callGatewayCli)("usage.cost", rpcOpts, { days });
            if (rpcOpts.json) {
                runtime_js_1.defaultRuntime.writeJson(result);
                return;
            }
            const rich = (0, theme_js_1.isRich)();
            const summary = result;
            for (const line of await renderCostUsageSummaryAsync(summary, days, rich)) {
                runtime_js_1.defaultRuntime.log(line);
            }
        }, "Gateway usage cost failed");
    }));
    (0, call_js_1.gatewayCallOpts)(gateway
        .command("health")
        .description("Fetch Gateway health")
        .action(async (opts, command) => {
        await runGatewayCommand(async () => {
            const rpcOpts = resolveGatewayRpcOptions(opts, command);
            const [{ formatHealthChannelLines }, { styleHealthChannelLine }] = await Promise.all([
                loadGatewayHealthModule(),
                loadHealthStyleModule(),
            ]);
            const result = await (0, call_js_1.callGatewayCli)("health", rpcOpts);
            if (rpcOpts.json) {
                runtime_js_1.defaultRuntime.writeJson(result);
                return;
            }
            const rich = (0, theme_js_1.isRich)();
            const obj = result && typeof result === "object" ? result : {};
            const durationMs = typeof obj.durationMs === "number" ? obj.durationMs : null;
            runtime_js_1.defaultRuntime.log((0, theme_js_1.colorize)(rich, theme_js_1.theme.heading, "Gateway Health"));
            runtime_js_1.defaultRuntime.log(`${(0, theme_js_1.colorize)(rich, theme_js_1.theme.success, "OK")}${durationMs != null ? ` (${durationMs}ms)` : ""}`);
            if (obj.channels && typeof obj.channels === "object") {
                for (const line of formatHealthChannelLines(obj)) {
                    runtime_js_1.defaultRuntime.log(styleHealthChannelLine(line, rich));
                }
            }
        });
    }));
    gateway
        .command("probe")
        .description("Show gateway reachability + discovery + health + status summary (local + remote)")
        .option("--url <url>", "Explicit Gateway WebSocket URL (still probes localhost)")
        .option("--ssh <target>", "SSH target for remote gateway tunnel (user@host or user@host:port)")
        .option("--ssh-identity <path>", "SSH identity file path")
        .option("--ssh-auto", "Try to derive an SSH target from Bonjour discovery", false)
        .option("--token <token>", "Gateway token (applies to all probes)")
        .option("--password <password>", "Gateway password (applies to all probes)")
        .option("--timeout <ms>", "Overall probe budget in ms", "3000")
        .option("--json", "Output JSON", false)
        .action(async (opts, command) => {
        await runGatewayCommand(async () => {
            const rpcOpts = resolveGatewayRpcOptions(opts, command);
            const { gatewayStatusCommand } = await loadGatewayStatusModule();
            await gatewayStatusCommand(rpcOpts, runtime_js_1.defaultRuntime);
        });
    });
    gateway
        .command("discover")
        .description("Discover gateways via Bonjour (local + wide-area if configured)")
        .option("--timeout <ms>", "Per-command timeout in ms", "2000")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        await runGatewayCommand(async () => {
            const [{ readSourceConfigBestEffort }, { discoverGatewayBeacons }, { resolveWideAreaDiscoveryDomain },] = await Promise.all([
                loadConfigModule(),
                loadBonjourDiscoveryModule(),
                loadWideAreaDnsModule(),
            ]);
            const cfg = await readSourceConfigBestEffort();
            const wideAreaDomain = resolveWideAreaDiscoveryDomain({
                configDomain: cfg.discovery?.wideArea?.domain,
            });
            const timeoutMs = (0, discover_js_1.parseDiscoverTimeoutMs)(opts.timeout, 2000);
            const domains = ["local.", ...(wideAreaDomain ? [wideAreaDomain] : [])];
            const beacons = await (0, progress_js_1.withProgress)({
                label: "Scanning for gateways…",
                indeterminate: true,
                enabled: opts.json !== true,
                delayMs: 0,
            }, async () => await discoverGatewayBeacons({ timeoutMs, wideAreaDomain }));
            const deduped = (0, discover_js_1.dedupeBeacons)(beacons).toSorted((a, b) => (a.displayName || a.instanceName).localeCompare(b.displayName || b.instanceName));
            if (opts.json) {
                const enriched = deduped.map((b) => {
                    const host = (0, discover_js_1.pickBeaconHost)(b);
                    const port = (0, discover_js_1.pickGatewayPort)(b);
                    return { ...b, wsUrl: host ? `ws://${host}:${port}` : null };
                });
                runtime_js_1.defaultRuntime.writeJson({
                    timeoutMs,
                    domains,
                    count: enriched.length,
                    beacons: enriched,
                });
                return;
            }
            const rich = (0, theme_js_1.isRich)();
            runtime_js_1.defaultRuntime.log((0, theme_js_1.colorize)(rich, theme_js_1.theme.heading, "Gateway Discovery"));
            runtime_js_1.defaultRuntime.log((0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, `Found ${deduped.length} gateway(s) · domains: ${domains.join(", ")}`));
            if (deduped.length === 0) {
                return;
            }
            for (const beacon of deduped) {
                for (const line of (0, discover_js_1.renderBeaconLines)(beacon, rich)) {
                    runtime_js_1.defaultRuntime.log(line);
                }
            }
        }, "gateway discover failed");
    });
}
