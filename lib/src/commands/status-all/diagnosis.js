"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.appendStatusAllDiagnosis = appendStatusAllDiagnosis;
const issue_format_js_1 = require("../../config/issue-format.js");
const launchd_js_1 = require("../../daemon/launchd.js");
const ports_js_1 = require("../../infra/ports.js");
const restart_sentinel_js_1 = require("../../infra/restart-sentinel.js");
const status_js_1 = require("../../plugins/status.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const format_js_1 = require("./format.js");
const gateway_js_1 = require("./gateway.js");
async function appendStatusAllDiagnosis(params) {
    const { lines, muted, ok, warn, fail } = params;
    const emitCheck = (label, status) => {
        const icon = status === "ok" ? ok("✓") : status === "warn" ? warn("!") : fail("✗");
        const colored = status === "ok" ? ok(label) : status === "warn" ? warn(label) : fail(label);
        lines.push(`${icon} ${colored}`);
    };
    lines.push("");
    lines.push(muted("Gateway connection details:"));
    for (const line of (0, format_js_1.redactSecrets)(params.connectionDetailsForReport)
        .split("\n")
        .map((l) => l.trimEnd())) {
        lines.push(`  ${muted(line)}`);
    }
    lines.push("");
    if (params.snap) {
        const status = !params.snap.exists ? "fail" : params.snap.valid ? "ok" : "warn";
        emitCheck(`Config: ${params.snap.path ?? "(unknown)"}`, status);
        const issues = [...(params.snap.legacyIssues ?? []), ...(params.snap.issues ?? [])];
        const uniqueIssues = issues.filter((issue, index) => issues.findIndex((x) => x.path === issue.path && x.message === issue.message) === index);
        for (const issue of uniqueIssues.slice(0, 12)) {
            lines.push(`  ${(0, issue_format_js_1.formatConfigIssueLine)(issue, "-")}`);
        }
        if (uniqueIssues.length > 12) {
            lines.push(`  ${muted(`… +${uniqueIssues.length - 12} more`)}`);
        }
    }
    else {
        emitCheck("Config: read failed", "warn");
    }
    if (params.remoteUrlMissing) {
        lines.push("");
        emitCheck("Gateway remote mode misconfigured (gateway.remote.url missing)", "warn");
        lines.push(`  ${muted("Fix: set gateway.remote.url, or set gateway.mode=local.")}`);
    }
    emitCheck(`Secret diagnostics (${params.secretDiagnostics.length})`, params.secretDiagnostics.length === 0 ? "ok" : "warn");
    for (const diagnostic of params.secretDiagnostics.slice(0, 10)) {
        lines.push(`  - ${muted((0, format_js_1.redactSecrets)(diagnostic))}`);
    }
    if (params.secretDiagnostics.length > 10) {
        lines.push(`  ${muted(`… +${params.secretDiagnostics.length - 10} more`)}`);
    }
    if (params.sentinel?.payload) {
        emitCheck("Restart sentinel present", "warn");
        lines.push(`  ${muted(`${(0, restart_sentinel_js_1.summarizeRestartSentinel)(params.sentinel.payload)} · ${(0, format_js_1.formatTimeAgo)(Date.now() - params.sentinel.payload.ts)}`)}`);
    }
    else {
        emitCheck("Restart sentinel: none", "ok");
    }
    const lastErrClean = (0, string_coerce_js_1.normalizeOptionalString)(params.lastErr) ?? "";
    const isTrivialLastErr = lastErrClean.length < 8 || lastErrClean === "}" || lastErrClean === "{";
    if (lastErrClean && !isTrivialLastErr) {
        lines.push("");
        lines.push(muted("Gateway last log line:"));
        lines.push(`  ${muted((0, format_js_1.redactSecrets)(lastErrClean))}`);
    }
    if (params.portUsage) {
        const benignDualStackLoopback = (0, ports_js_1.isDualStackLoopbackGatewayListeners)(params.portUsage.listeners, params.port);
        const portOk = params.portUsage.listeners.length === 0 || benignDualStackLoopback;
        emitCheck(`Port ${params.port}`, portOk ? "ok" : "warn");
        if (!portOk) {
            for (const line of (0, ports_js_1.formatPortDiagnostics)(params.portUsage)) {
                lines.push(`  ${muted(line)}`);
            }
        }
        else if (benignDualStackLoopback) {
            lines.push(`  ${muted("Detected dual-stack loopback listeners (127.0.0.1 + ::1) for one gateway process.")}`);
        }
    }
    {
        const backend = params.tailscale.backendState ?? "unknown";
        const okBackend = backend === "Running";
        const hasDns = Boolean(params.tailscale.dnsName);
        const label = params.tailscaleMode === "off"
            ? `Tailscale: off · ${backend}${params.tailscale.dnsName ? ` · ${params.tailscale.dnsName}` : ""}`
            : `Tailscale: ${params.tailscaleMode} · ${backend}${params.tailscale.dnsName ? ` · ${params.tailscale.dnsName}` : ""}`;
        emitCheck(label, okBackend && (params.tailscaleMode === "off" || hasDns) ? "ok" : "warn");
        if (params.tailscale.error) {
            lines.push(`  ${muted(`error: ${params.tailscale.error}`)}`);
        }
        if (params.tailscale.ips.length > 0) {
            lines.push(`  ${muted(`ips: ${params.tailscale.ips.slice(0, 3).join(", ")}${params.tailscale.ips.length > 3 ? "…" : ""}`)}`);
        }
        if (params.tailscaleHttpsUrl) {
            lines.push(`  ${muted(`https: ${params.tailscaleHttpsUrl}`)}`);
        }
    }
    if (params.skillStatus) {
        const eligible = params.skillStatus.skills.filter((s) => s.eligible).length;
        const missing = params.skillStatus.skills.filter((s) => s.eligible && Object.values(s.missing).some((arr) => arr.length)).length;
        emitCheck(`Skills: ${eligible} eligible · ${missing} missing · ${params.skillStatus.workspaceDir}`, missing === 0 ? "ok" : "warn");
    }
    emitCheck(`Plugin compatibility (${params.pluginCompatibility.length || "none"})`, params.pluginCompatibility.length === 0 ? "ok" : "warn");
    for (const notice of params.pluginCompatibility.slice(0, 12)) {
        const severity = notice.severity === "warn" ? "warn" : "info";
        lines.push(`  - [${severity}] ${(0, status_js_1.formatPluginCompatibilityNotice)(notice)}`);
    }
    if (params.pluginCompatibility.length > 12) {
        lines.push(`  ${muted(`… +${params.pluginCompatibility.length - 12} more`)}`);
    }
    params.progress.setLabel("Reading logs…");
    const logPaths = (() => {
        try {
            return (0, launchd_js_1.resolveGatewayLogPaths)(process.env);
        }
        catch {
            return null;
        }
    })();
    if (logPaths) {
        params.progress.setLabel("Reading logs…");
        const [stderrTail, stdoutTail] = await Promise.all([
            (0, gateway_js_1.readFileTailLines)(logPaths.stderrPath, 40).catch(() => []),
            (0, gateway_js_1.readFileTailLines)(logPaths.stdoutPath, 40).catch(() => []),
        ]);
        if (stderrTail.length > 0 || stdoutTail.length > 0) {
            lines.push("");
            lines.push(muted(`Gateway logs (tail, summarized): ${logPaths.logDir}`));
            lines.push(`  ${muted(`# stderr: ${logPaths.stderrPath}`)}`);
            for (const line of (0, gateway_js_1.summarizeLogTail)(stderrTail, { maxLines: 22 }).map(format_js_1.redactSecrets)) {
                lines.push(`  ${muted(line)}`);
            }
            lines.push(`  ${muted(`# stdout: ${logPaths.stdoutPath}`)}`);
            for (const line of (0, gateway_js_1.summarizeLogTail)(stdoutTail, { maxLines: 22 }).map(format_js_1.redactSecrets)) {
                lines.push(`  ${muted(line)}`);
            }
        }
    }
    params.progress.tick();
    if (params.channelsStatus) {
        emitCheck(`Channel issues (${params.channelIssues.length || "none"})`, params.channelIssues.length === 0 ? "ok" : "warn");
        for (const issue of params.channelIssues.slice(0, 12)) {
            const fixText = issue.fix ? ` · fix: ${issue.fix}` : "";
            lines.push(`  - ${issue.channel}[${issue.accountId}] ${issue.kind}: ${issue.message}${fixText}`);
        }
        if (params.channelIssues.length > 12) {
            lines.push(`  ${muted(`… +${params.channelIssues.length - 12} more`)}`);
        }
    }
    else if (params.nodeOnlyGateway) {
        emitCheck(`Channel issues skipped (node-only mode; query ${params.nodeOnlyGateway.gatewayTarget})`, "ok");
    }
    else {
        emitCheck(`Channel issues skipped (gateway ${params.gatewayReachable ? "query failed" : "unreachable"})`, "warn");
    }
    const healthErr = (() => {
        if (!params.health || typeof params.health !== "object") {
            return "";
        }
        const record = params.health;
        if (!("error" in record)) {
            return "";
        }
        const value = record.error;
        if (!value) {
            return "";
        }
        if (typeof value === "string") {
            return value;
        }
        try {
            return JSON.stringify(value, null, 2);
        }
        catch {
            return "[unserializable error]";
        }
    })();
    if (healthErr) {
        lines.push("");
        lines.push(muted("Gateway health:"));
        lines.push(`  ${muted((0, format_js_1.redactSecrets)(healthErr))}`);
    }
    lines.push("");
    lines.push(muted("Pasteable debug report. Auth tokens redacted."));
    lines.push("Troubleshooting: https://docs.openclaw.ai/troubleshooting");
    lines.push("");
}
