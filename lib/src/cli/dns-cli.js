"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerDnsCli = registerDnsCli;
const node_child_process_1 = require("node:child_process");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const config_js_1 = require("../config/config.js");
const tailnet_js_1 = require("../infra/tailnet.js");
const widearea_dns_js_1 = require("../infra/widearea-dns.js");
const runtime_js_1 = require("../runtime.js");
const links_js_1 = require("../terminal/links.js");
const table_js_1 = require("../terminal/table.js");
const theme_js_1 = require("../terminal/theme.js");
function run(cmd, args, opts) {
    const res = (0, node_child_process_1.spawnSync)(cmd, args, {
        encoding: "utf-8",
        stdio: opts?.inherit ? "inherit" : "pipe",
    });
    if (res.error) {
        throw res.error;
    }
    if (!opts?.allowFailure && res.status !== 0) {
        const errText = typeof res.stderr === "string" && res.stderr.trim()
            ? res.stderr.trim()
            : `exit ${res.status ?? "unknown"}`;
        throw new Error(`${cmd} ${args.join(" ")} failed: ${errText}`);
    }
    return typeof res.stdout === "string" ? res.stdout : "";
}
function writeFileSudoIfNeeded(filePath, content) {
    try {
        node_fs_1.default.writeFileSync(filePath, content, "utf-8");
        return;
    }
    catch (err) {
        const code = err.code;
        if (code !== "EACCES" && code !== "EPERM") {
            throw err instanceof Error ? err : new Error(String(err));
        }
    }
    const res = (0, node_child_process_1.spawnSync)("sudo", ["tee", filePath], {
        input: content,
        encoding: "utf-8",
        stdio: ["pipe", "ignore", "inherit"],
    });
    if (res.error) {
        throw res.error;
    }
    if (res.status !== 0) {
        throw new Error(`sudo tee ${filePath} failed: exit ${res.status ?? "unknown"}`);
    }
}
function mkdirSudoIfNeeded(dirPath) {
    try {
        node_fs_1.default.mkdirSync(dirPath, { recursive: true });
        return;
    }
    catch (err) {
        const code = err.code;
        if (code !== "EACCES" && code !== "EPERM") {
            throw err instanceof Error ? err : new Error(String(err));
        }
    }
    run("sudo", ["mkdir", "-p", dirPath], { inherit: true });
}
function zoneFileNeedsBootstrap(zonePath) {
    if (!node_fs_1.default.existsSync(zonePath)) {
        return true;
    }
    try {
        const content = node_fs_1.default.readFileSync(zonePath, "utf-8");
        return !/\bSOA\b/.test(content) || !/\bNS\b/.test(content);
    }
    catch {
        return true;
    }
}
function detectBrewPrefix() {
    const out = run("brew", ["--prefix"]);
    const prefix = out.trim();
    if (!prefix) {
        throw new Error("failed to resolve Homebrew prefix");
    }
    return prefix;
}
function ensureImportLine(corefilePath, importGlob) {
    const existing = node_fs_1.default.readFileSync(corefilePath, "utf-8");
    if (existing.includes(importGlob)) {
        return false;
    }
    const next = `${existing.replace(/\s*$/, "")}\n\nimport ${importGlob}\n`;
    writeFileSudoIfNeeded(corefilePath, next);
    return true;
}
function registerDnsCli(program) {
    const dns = program
        .command("dns")
        .description("DNS helpers for wide-area discovery (Tailscale + CoreDNS)")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/dns", "docs.openclaw.ai/cli/dns")}\n`);
    dns
        .command("setup")
        .description("Set up CoreDNS to serve your discovery domain for unicast DNS-SD (Wide-Area Bonjour)")
        .option("--domain <domain>", "Wide-area discovery domain (e.g. openclaw.internal)")
        .option("--apply", "Install/update CoreDNS config and (re)start the service (requires sudo)", false)
        .action(async (opts) => {
        const cfg = (0, config_js_1.loadConfig)();
        const tailnetIPv4 = (0, tailnet_js_1.pickPrimaryTailnetIPv4)();
        const tailnetIPv6 = (0, tailnet_js_1.pickPrimaryTailnetIPv6)();
        const wideAreaDomain = (0, widearea_dns_js_1.resolveWideAreaDiscoveryDomain)({
            configDomain: opts.domain ?? cfg.discovery?.wideArea?.domain,
        });
        if (!wideAreaDomain) {
            throw new Error("No wide-area domain configured. Set discovery.wideArea.domain or pass --domain.");
        }
        const zonePath = (0, widearea_dns_js_1.getWideAreaZonePath)(wideAreaDomain);
        const tableWidth = (0, table_js_1.getTerminalTableWidth)();
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.heading("DNS setup"));
        runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
            width: tableWidth,
            columns: [
                { key: "Key", header: "Key", minWidth: 18 },
                { key: "Value", header: "Value", minWidth: 24, flex: true },
            ],
            rows: [
                { Key: "Domain", Value: wideAreaDomain },
                { Key: "Zone file", Value: zonePath },
                {
                    Key: "Tailnet IP",
                    Value: `${tailnetIPv4 ?? "—"}${tailnetIPv6 ? ` (v6 ${tailnetIPv6})` : ""}`,
                },
            ],
        }).trimEnd());
        runtime_js_1.defaultRuntime.log("");
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.heading("Recommended config ($OPENCLAW_CONFIG_PATH, default ~/.openclaw/openclaw.json):"));
        runtime_js_1.defaultRuntime.writeJson({
            gateway: { bind: "auto" },
            discovery: { wideArea: { enabled: true, domain: wideAreaDomain } },
        });
        runtime_js_1.defaultRuntime.log("");
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.heading("Tailscale admin (DNS → Nameservers):"));
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted(`- Add nameserver: ${tailnetIPv4 ?? "<this machine's tailnet IPv4>"}`));
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted(`- Restrict to domain (Split DNS): ${wideAreaDomain.replace(/\.$/, "")}`));
        if (!opts.apply) {
            runtime_js_1.defaultRuntime.log("");
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted("Run with --apply to install CoreDNS and configure it."));
            return;
        }
        if (process.platform !== "darwin") {
            throw new Error("dns setup is currently supported on macOS only");
        }
        if (!tailnetIPv4 && !tailnetIPv6) {
            throw new Error("no tailnet IP detected; ensure Tailscale is running on this machine");
        }
        const prefix = detectBrewPrefix();
        const etcDir = node_path_1.default.join(prefix, "etc", "coredns");
        const corefilePath = node_path_1.default.join(etcDir, "Corefile");
        const confDir = node_path_1.default.join(etcDir, "conf.d");
        const importGlob = node_path_1.default.join(confDir, "*.server");
        const serverPath = node_path_1.default.join(confDir, `${wideAreaDomain.replace(/\.$/, "")}.server`);
        run("brew", ["list", "coredns"], { allowFailure: true });
        run("brew", ["install", "coredns"], {
            inherit: true,
            allowFailure: true,
        });
        mkdirSudoIfNeeded(confDir);
        if (!node_fs_1.default.existsSync(corefilePath)) {
            writeFileSudoIfNeeded(corefilePath, `import ${importGlob}\n`);
        }
        else {
            ensureImportLine(corefilePath, importGlob);
        }
        const bindArgs = [tailnetIPv4, tailnetIPv6].filter((v) => Boolean(v?.trim()));
        const server = [
            `${wideAreaDomain.replace(/\.$/, "")}:53 {`,
            `  bind ${bindArgs.join(" ")}`,
            `  file ${zonePath} {`,
            `    reload 10s`,
            `  }`,
            `  errors`,
            `  log`,
            `}`,
            ``,
        ].join("\n");
        writeFileSudoIfNeeded(serverPath, server);
        // Ensure the gateway can write its zone file path.
        await node_fs_1.default.promises.mkdir(node_path_1.default.dirname(zonePath), { recursive: true });
        if (zoneFileNeedsBootstrap(zonePath)) {
            const y = new Date().getUTCFullYear();
            const m = String(new Date().getUTCMonth() + 1).padStart(2, "0");
            const d = String(new Date().getUTCDate()).padStart(2, "0");
            const serial = `${y}${m}${d}01`;
            const zoneLines = [
                `; created by openclaw dns setup (will be overwritten by the gateway when wide-area discovery is enabled)`,
                `$ORIGIN ${wideAreaDomain}`,
                `$TTL 60`,
                `@ IN SOA ns1 hostmaster ${serial} 7200 3600 1209600 60`,
                `@ IN NS ns1`,
                tailnetIPv4 ? `ns1 IN A ${tailnetIPv4}` : null,
                tailnetIPv6 ? `ns1 IN AAAA ${tailnetIPv6}` : null,
                ``,
            ].filter((line) => Boolean(line));
            node_fs_1.default.writeFileSync(zonePath, zoneLines.join("\n"), "utf-8");
        }
        runtime_js_1.defaultRuntime.log("");
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.heading("Starting CoreDNS (sudo)…"));
        run("sudo", ["brew", "services", "restart", "coredns"], {
            inherit: true,
        });
        if (cfg.discovery?.wideArea?.enabled !== true) {
            runtime_js_1.defaultRuntime.log("");
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted("Note: enable discovery.wideArea.enabled in the active OpenClaw config ($OPENCLAW_CONFIG_PATH, default ~/.openclaw/openclaw.json) on the gateway and restart the gateway so it writes the DNS-SD zone."));
        }
    });
}
