"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.noteWorkspaceStatus = noteWorkspaceStatus;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const skills_status_js_1 = require("../agents/skills-status.js");
const command_format_js_1 = require("../cli/command-format.js");
const status_js_1 = require("../plugins/status.js");
const runtime_internal_js_1 = require("../tasks/runtime-internal.js");
const task_flow_runtime_internal_js_1 = require("../tasks/task-flow-runtime-internal.js");
const note_js_1 = require("../terminal/note.js");
const doctor_workspace_js_1 = require("./doctor-workspace.js");
function noteFlowRecoveryHints() {
    const suspicious = (0, task_flow_runtime_internal_js_1.listTaskFlowRecords)().flatMap((flow) => {
        const tasks = (0, runtime_internal_js_1.listTasksForFlowId)(flow.flowId);
        const findings = [];
        if (flow.syncMode === "managed" &&
            flow.status === "running" &&
            tasks.length === 0 &&
            flow.waitJson === undefined) {
            findings.push(`${flow.flowId}: running managed TaskFlow has no linked tasks or wait state; inspect or cancel it manually.`);
        }
        if (flow.status === "blocked" &&
            flow.blockedTaskId &&
            !tasks.some((task) => task.taskId === flow.blockedTaskId)) {
            findings.push(`${flow.flowId}: blocked TaskFlow points at missing task ${flow.blockedTaskId}; inspect before retrying.`);
        }
        return findings;
    });
    if (suspicious.length === 0) {
        return;
    }
    (0, note_js_1.note)([
        ...suspicious.slice(0, 5),
        suspicious.length > 5 ? `...and ${suspicious.length - 5} more.` : null,
        `Inspect: ${(0, command_format_js_1.formatCliCommand)("openclaw tasks flow show <flow-id>")}`,
        `Cancel: ${(0, command_format_js_1.formatCliCommand)("openclaw tasks flow cancel <flow-id>")}`,
    ]
        .filter((line) => Boolean(line))
        .join("\n"), "TaskFlow recovery");
}
function noteWorkspaceStatus(cfg) {
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const legacyWorkspace = (0, doctor_workspace_js_1.detectLegacyWorkspaceDirs)({ workspaceDir });
    if (legacyWorkspace.legacyDirs.length > 0) {
        (0, note_js_1.note)((0, doctor_workspace_js_1.formatLegacyWorkspaceWarning)(legacyWorkspace), "Extra workspace");
    }
    const skillsReport = (0, skills_status_js_1.buildWorkspaceSkillStatus)(workspaceDir, { config: cfg });
    (0, note_js_1.note)([
        `Eligible: ${skillsReport.skills.filter((s) => s.eligible).length}`,
        `Missing requirements: ${skillsReport.skills.filter((s) => !s.eligible && !s.disabled && !s.blockedByAllowlist)
            .length}`,
        `Blocked by allowlist: ${skillsReport.skills.filter((s) => s.blockedByAllowlist).length}`,
    ].join("\n"), "Skills status");
    const pluginRegistry = (0, status_js_1.buildPluginDiagnosticsReport)({
        config: cfg,
        workspaceDir,
    });
    if (pluginRegistry.plugins.length > 0) {
        const loaded = pluginRegistry.plugins.filter((p) => p.status === "loaded");
        const disabled = pluginRegistry.plugins.filter((p) => p.status === "disabled");
        const errored = pluginRegistry.plugins.filter((p) => p.status === "error");
        const imported = pluginRegistry.plugins.filter((p) => p.imported);
        const lines = [
            `Loaded: ${loaded.length}`,
            `Imported: ${imported.length}`,
            `Disabled: ${disabled.length}`,
            `Errors: ${errored.length}`,
            errored.length > 0
                ? `- ${errored
                    .slice(0, 10)
                    .map((p) => p.id)
                    .join("\n- ")}${errored.length > 10 ? "\n- ..." : ""}`
                : null,
        ].filter((line) => Boolean(line));
        const bundlePlugins = loaded.filter((p) => p.format === "bundle" && (p.bundleCapabilities?.length ?? 0) > 0);
        if (bundlePlugins.length > 0) {
            const allCaps = new Set(bundlePlugins.flatMap((p) => p.bundleCapabilities ?? []));
            lines.push(`Bundle plugins: ${bundlePlugins.length} (${[...allCaps].toSorted().join(", ")})`);
        }
        (0, note_js_1.note)(lines.join("\n"), "Plugins");
    }
    const compatibilityWarnings = (0, status_js_1.buildPluginCompatibilityWarnings)({
        config: cfg,
        workspaceDir,
        report: pluginRegistry,
    });
    if (compatibilityWarnings.length > 0) {
        (0, note_js_1.note)(compatibilityWarnings.map((line) => `- ${line}`).join("\n"), "Plugin compatibility");
    }
    if (pluginRegistry.diagnostics.length > 0) {
        const lines = pluginRegistry.diagnostics.map((diag) => {
            const prefix = diag.level.toUpperCase();
            const plugin = diag.pluginId ? ` ${diag.pluginId}` : "";
            const source = diag.source ? ` (${diag.source})` : "";
            return `- ${prefix}${plugin}: ${diag.message}${source}`;
        });
        (0, note_js_1.note)(lines.join("\n"), "Plugin diagnostics");
    }
    noteFlowRecoveryHints();
    return { workspaceDir };
}
