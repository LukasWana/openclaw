"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireValidConfigFileSnapshot = requireValidConfigFileSnapshot;
exports.requireValidConfigSnapshot = requireValidConfigSnapshot;
const command_format_js_1 = require("../cli/command-format.js");
const config_js_1 = require("../config/config.js");
const issue_format_js_1 = require("../config/issue-format.js");
const status_js_1 = require("../plugins/status.js");
async function requireValidConfigFileSnapshot(runtime, opts) {
    const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
    if (snapshot.exists && !snapshot.valid) {
        const issues = snapshot.issues.length > 0
            ? (0, issue_format_js_1.formatConfigIssueLines)(snapshot.issues, "-").join("\n")
            : "Unknown validation issue.";
        runtime.error(`Config invalid:\n${issues}`);
        runtime.error(`Fix the config or run ${(0, command_format_js_1.formatCliCommand)("openclaw doctor")}.`);
        runtime.exit(1);
        return null;
    }
    if (opts?.includeCompatibilityAdvisory !== true) {
        return snapshot;
    }
    const compatibility = (0, status_js_1.buildPluginCompatibilityNotices)({ config: snapshot.config });
    if (compatibility.length > 0) {
        runtime.log([
            `Plugin compatibility: ${compatibility.length} notice${compatibility.length === 1 ? "" : "s"}.`,
            ...compatibility
                .slice(0, 3)
                .map((notice) => `- ${(0, status_js_1.formatPluginCompatibilityNotice)(notice)}`),
            ...(compatibility.length > 3 ? [`- ... +${compatibility.length - 3} more`] : []),
            `Review: ${(0, command_format_js_1.formatCliCommand)("openclaw doctor")}`,
        ].join("\n"));
    }
    return snapshot;
}
async function requireValidConfigSnapshot(runtime, opts) {
    return (await requireValidConfigFileSnapshot(runtime, opts))?.config ?? null;
}
