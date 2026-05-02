"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkGatewayHealth = checkGatewayHealth;
exports.probeGatewayMemoryStatus = probeGatewayMemoryStatus;
const call_js_1 = require("../gateway/call.js");
const channels_status_issues_js_1 = require("../infra/channels-status-issues.js");
const errors_js_1 = require("../infra/errors.js");
const note_js_1 = require("../terminal/note.js");
const health_format_js_1 = require("./health-format.js");
const health_js_1 = require("./health.js");
async function checkGatewayHealth(params) {
    const gatewayDetails = (0, call_js_1.buildGatewayConnectionDetails)({ config: params.cfg });
    const timeoutMs = typeof params.timeoutMs === "number" && params.timeoutMs > 0 ? params.timeoutMs : 10000;
    let healthOk = false;
    try {
        await (0, health_js_1.healthCommand)({ json: false, timeoutMs, config: params.cfg }, params.runtime);
        healthOk = true;
    }
    catch (err) {
        const message = String(err);
        if (message.includes("gateway closed")) {
            (0, note_js_1.note)("Gateway not running.", "Gateway");
            (0, note_js_1.note)(gatewayDetails.message, "Gateway connection");
        }
        else {
            params.runtime.error((0, health_format_js_1.formatHealthCheckFailure)(err));
        }
    }
    if (healthOk) {
        try {
            const status = await (0, call_js_1.callGateway)({
                method: "channels.status",
                params: { probe: true, timeoutMs: 5000 },
                timeoutMs: 6000,
            });
            const issues = (0, channels_status_issues_js_1.collectChannelStatusIssues)(status);
            if (issues.length > 0) {
                (0, note_js_1.note)(issues
                    .map((issue) => `- ${issue.channel} ${issue.accountId}: ${issue.message}${issue.fix ? ` (${issue.fix})` : ""}`)
                    .join("\n"), "Channel warnings");
            }
        }
        catch {
            // ignore: doctor already reported gateway health
        }
    }
    return { healthOk };
}
async function probeGatewayMemoryStatus(params) {
    const timeoutMs = typeof params.timeoutMs === "number" && params.timeoutMs > 0 ? params.timeoutMs : 8000;
    try {
        const payload = await (0, call_js_1.callGateway)({
            method: "doctor.memory.status",
            timeoutMs,
            config: params.cfg,
        });
        return {
            checked: true,
            ready: payload.embedding.ok,
            error: payload.embedding.error,
        };
    }
    catch (err) {
        const message = (0, errors_js_1.formatErrorMessage)(err);
        return {
            checked: true,
            ready: false,
            error: `gateway memory probe unavailable: ${message}`,
        };
    }
}
