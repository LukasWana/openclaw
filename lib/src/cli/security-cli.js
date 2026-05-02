"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerSecurityCli = registerSecurityCli;
const config_js_1 = require("../config/config.js");
const runtime_js_1 = require("../runtime.js");
const audit_js_1 = require("../security/audit.js");
const fix_js_1 = require("../security/fix.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const links_js_1 = require("../terminal/links.js");
const theme_js_1 = require("../terminal/theme.js");
const utils_js_1 = require("../utils.js");
const command_format_js_1 = require("./command-format.js");
const command_secret_gateway_js_1 = require("./command-secret-gateway.js");
const command_secret_targets_js_1 = require("./command-secret-targets.js");
const help_format_js_1 = require("./help-format.js");
function formatSummary(summary) {
    const rich = (0, theme_js_1.isRich)();
    const c = summary.critical;
    const w = summary.warn;
    const i = summary.info;
    const parts = [];
    parts.push(rich ? theme_js_1.theme.error(`${c} critical`) : `${c} critical`);
    parts.push(rich ? theme_js_1.theme.warn(`${w} warn`) : `${w} warn`);
    parts.push(rich ? theme_js_1.theme.muted(`${i} info`) : `${i} info`);
    return parts.join(" · ");
}
function registerSecurityCli(program) {
    const security = program
        .command("security")
        .description("Audit local config and state for common security foot-guns")
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${(0, help_format_js_1.formatHelpExamples)([
        ["openclaw security audit", "Run a local security audit."],
        ["openclaw security audit --deep", "Include best-effort live Gateway probe checks."],
        ["openclaw security audit --deep --token <token>", "Use explicit token for deep probe."],
        [
            "openclaw security audit --deep --password <password>",
            "Use explicit password for deep probe.",
        ],
        ["openclaw security audit --fix", "Apply safe remediations and file-permission fixes."],
        ["openclaw security audit --json", "Output machine-readable JSON."],
    ])}\n\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/security", "docs.openclaw.ai/cli/security")}\n`);
    security
        .command("audit")
        .description("Audit config + local state for common security foot-guns")
        .option("--deep", "Attempt live Gateway probe (best-effort)", false)
        .option("--token <token>", "Use explicit gateway token for deep probe auth")
        .option("--password <password>", "Use explicit gateway password for deep probe auth")
        .option("--fix", "Apply safe fixes (tighten defaults + chmod state/config)", false)
        .option("--json", "Print JSON", false)
        .action(async (opts) => {
        const token = (0, string_coerce_js_1.normalizeOptionalString)(opts.token);
        const password = (0, string_coerce_js_1.normalizeOptionalString)(opts.password);
        const fixResult = opts.fix ? await (0, fix_js_1.fixSecurityFootguns)().catch((_err) => null) : null;
        const sourceConfig = (0, config_js_1.loadConfig)();
        const { resolvedConfig: cfg, diagnostics: secretDiagnostics } = await (0, command_secret_gateway_js_1.resolveCommandSecretRefsViaGateway)({
            config: sourceConfig,
            commandName: "security audit",
            targetIds: (0, command_secret_targets_js_1.getSecurityAuditCommandSecretTargetIds)(),
            mode: "read_only_status",
        });
        const report = await (0, audit_js_1.runSecurityAudit)({
            config: cfg,
            sourceConfig,
            deep: Boolean(opts.deep),
            includeFilesystem: true,
            includeChannelSecurity: true,
            deepProbeAuth: token || password
                ? { ...(token ? { token } : {}), ...(password ? { password } : {}) }
                : undefined,
        });
        if (opts.json) {
            runtime_js_1.defaultRuntime.writeJson(fixResult
                ? { fix: fixResult, report, secretDiagnostics }
                : { ...report, secretDiagnostics });
            return;
        }
        const rich = (0, theme_js_1.isRich)();
        const heading = (text) => (rich ? theme_js_1.theme.heading(text) : text);
        const muted = (text) => (rich ? theme_js_1.theme.muted(text) : text);
        const lines = [];
        lines.push(heading("OpenClaw security audit"));
        lines.push(muted(`Summary: ${formatSummary(report.summary)}`));
        lines.push(muted(`Run deeper: ${(0, command_format_js_1.formatCliCommand)("openclaw security audit --deep")}`));
        for (const diagnostic of secretDiagnostics) {
            lines.push(muted(`[secrets] ${diagnostic}`));
        }
        if (opts.fix) {
            lines.push(muted(`Fix: ${(0, command_format_js_1.formatCliCommand)("openclaw security audit --fix")}`));
            if (!fixResult) {
                lines.push(muted("Fixes: failed to apply (unexpected error)"));
            }
            else if (fixResult.errors.length === 0 &&
                fixResult.changes.length === 0 &&
                fixResult.actions.every((a) => !a.ok)) {
                lines.push(muted("Fixes: no changes applied"));
            }
            else {
                lines.push("");
                lines.push(heading("FIX"));
                for (const change of fixResult.changes) {
                    lines.push(muted(`  ${(0, utils_js_1.shortenHomeInString)(change)}`));
                }
                for (const action of fixResult.actions) {
                    if (action.kind === "chmod") {
                        const mode = action.mode.toString(8).padStart(3, "0");
                        if (action.ok) {
                            lines.push(muted(`  chmod ${mode} ${(0, utils_js_1.shortenHomePath)(action.path)}`));
                        }
                        else if (action.skipped) {
                            lines.push(muted(`  skip chmod ${mode} ${(0, utils_js_1.shortenHomePath)(action.path)} (${action.skipped})`));
                        }
                        else if (action.error) {
                            lines.push(muted(`  chmod ${mode} ${(0, utils_js_1.shortenHomePath)(action.path)} failed: ${action.error}`));
                        }
                        continue;
                    }
                    const command = (0, utils_js_1.shortenHomeInString)(action.command);
                    if (action.ok) {
                        lines.push(muted(`  ${command}`));
                    }
                    else if (action.skipped) {
                        lines.push(muted(`  skip ${command} (${action.skipped})`));
                    }
                    else if (action.error) {
                        lines.push(muted(`  ${command} failed: ${action.error}`));
                    }
                }
                if (fixResult.errors.length > 0) {
                    for (const err of fixResult.errors) {
                        lines.push(muted(`  error: ${(0, utils_js_1.shortenHomeInString)(err)}`));
                    }
                }
            }
        }
        const bySeverity = (sev) => report.findings.filter((f) => f.severity === sev);
        const render = (sev) => {
            const list = bySeverity(sev);
            if (list.length === 0) {
                return;
            }
            const label = sev === "critical"
                ? rich
                    ? theme_js_1.theme.error("CRITICAL")
                    : "CRITICAL"
                : sev === "warn"
                    ? rich
                        ? theme_js_1.theme.warn("WARN")
                        : "WARN"
                    : rich
                        ? theme_js_1.theme.muted("INFO")
                        : "INFO";
            lines.push("");
            lines.push(heading(label));
            for (const f of list) {
                lines.push(`${theme_js_1.theme.muted(f.checkId)} ${f.title}`);
                lines.push(`  ${f.detail}`);
                if (f.remediation?.trim()) {
                    lines.push(`  ${muted(`Fix: ${f.remediation.trim()}`)}`);
                }
            }
        };
        render("critical");
        render("warn");
        render("info");
        runtime_js_1.defaultRuntime.log(lines.join("\n"));
    });
}
