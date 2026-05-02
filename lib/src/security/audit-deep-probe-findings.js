"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectDeepProbeFindings = collectDeepProbeFindings;
const command_format_js_1 = require("../cli/command-format.js");
function collectDeepProbeFindings(params) {
    const findings = [];
    if (params.deep?.gateway?.attempted && !params.deep.gateway.ok) {
        findings.push({
            checkId: "gateway.probe_failed",
            severity: "warn",
            title: "Gateway probe failed (deep)",
            detail: params.deep.gateway.error ?? "gateway unreachable",
            remediation: `Run "${(0, command_format_js_1.formatCliCommand)("openclaw status --all")}" to debug connectivity/auth, then re-run "${(0, command_format_js_1.formatCliCommand)("openclaw security audit --deep")}".`,
        });
    }
    if (params.authWarning) {
        findings.push({
            checkId: "gateway.probe_auth_secretref_unavailable",
            severity: "warn",
            title: "Gateway probe auth SecretRef is unavailable",
            detail: params.authWarning,
            remediation: `Set OPENCLAW_GATEWAY_TOKEN/OPENCLAW_GATEWAY_PASSWORD in this shell or resolve the external secret provider, then re-run "${(0, command_format_js_1.formatCliCommand)("openclaw security audit --deep")}".`,
        });
    }
    return findings;
}
