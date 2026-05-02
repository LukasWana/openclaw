"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatElevatedUnavailableMessage = formatElevatedUnavailableMessage;
const command_format_js_1 = require("../../cli/command-format.js");
function formatElevatedUnavailableMessage(params) {
    const lines = [];
    lines.push(`elevated is not available right now (runtime=${params.runtimeSandboxed ? "sandboxed" : "direct"}).`);
    if (params.failures.length > 0) {
        lines.push(`Failing gates: ${params.failures.map((f) => `${f.gate} (${f.key})`).join(", ")}`);
    }
    else {
        lines.push("Failing gates: enabled (tools.elevated.enabled / agents.list[].tools.elevated.enabled), allowFrom (tools.elevated.allowFrom.<provider>).");
    }
    lines.push("Fix-it keys:");
    lines.push("- tools.elevated.enabled");
    lines.push("- tools.elevated.allowFrom.<provider>");
    lines.push("- agents.list[].tools.elevated.enabled");
    lines.push("- agents.list[].tools.elevated.allowFrom.<provider>");
    if (params.sessionKey) {
        lines.push(`See: ${(0, command_format_js_1.formatCliCommand)(`openclaw sandbox explain --session ${params.sessionKey}`)}`);
    }
    return lines.join("\n");
}
