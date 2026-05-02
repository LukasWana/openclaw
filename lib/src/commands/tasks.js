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
exports.tasksListCommand = tasksListCommand;
exports.tasksShowCommand = tasksShowCommand;
exports.tasksNotifyCommand = tasksNotifyCommand;
exports.tasksCancelCommand = tasksCancelCommand;
exports.tasksAuditCommand = tasksAuditCommand;
exports.tasksMaintenanceCommand = tasksMaintenanceCommand;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const runtime_internal_js_1 = require("../tasks/runtime-internal.js");
const task_flow_registry_audit_js_1 = require("../tasks/task-flow-registry.audit.js");
const task_flow_registry_maintenance_js_1 = require("../tasks/task-flow-registry.maintenance.js");
const task_registry_audit_js_1 = require("../tasks/task-registry.audit.js");
const task_registry_maintenance_js_1 = require("../tasks/task-registry.maintenance.js");
const task_registry_reconcile_js_1 = require("../tasks/task-registry.reconcile.js");
const task_registry_summary_js_1 = require("../tasks/task-registry.summary.js");
const theme_js_1 = require("../terminal/theme.js");
const RUNTIME_PAD = 8;
const STATUS_PAD = 10;
const DELIVERY_PAD = 14;
const ID_PAD = 10;
const RUN_PAD = 10;
const info = theme_js_1.theme.info;
async function loadTaskCancelConfig() {
    const { loadConfig } = await Promise.resolve().then(() => __importStar(require("../config/config.js")));
    return loadConfig();
}
function truncate(value, maxChars) {
    if (value.length <= maxChars) {
        return value;
    }
    if (maxChars <= 1) {
        return value.slice(0, maxChars);
    }
    return `${value.slice(0, maxChars - 1)}…`;
}
function shortToken(value, maxChars = ID_PAD) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return "n/a";
    }
    return truncate(trimmed, maxChars);
}
function formatTaskStatusCell(status, rich) {
    const padded = status.padEnd(STATUS_PAD);
    if (!rich) {
        return padded;
    }
    if (status === "succeeded") {
        return theme_js_1.theme.success(padded);
    }
    if (status === "failed" || status === "lost" || status === "timed_out") {
        return theme_js_1.theme.error(padded);
    }
    if (status === "running") {
        return theme_js_1.theme.accentBright(padded);
    }
    return theme_js_1.theme.muted(padded);
}
function formatTaskRows(tasks, rich) {
    const header = [
        "Task".padEnd(ID_PAD),
        "Kind".padEnd(RUNTIME_PAD),
        "Status".padEnd(STATUS_PAD),
        "Delivery".padEnd(DELIVERY_PAD),
        "Run".padEnd(RUN_PAD),
        "Child Session",
        "Summary",
    ].join(" ");
    const lines = [rich ? theme_js_1.theme.heading(header) : header];
    for (const task of tasks) {
        const summary = truncate((0, string_coerce_js_1.normalizeOptionalString)(task.terminalSummary) ||
            (0, string_coerce_js_1.normalizeOptionalString)(task.progressSummary) ||
            (0, string_coerce_js_1.normalizeOptionalString)(task.label) ||
            task.task.trim(), 80);
        const line = [
            shortToken(task.taskId).padEnd(ID_PAD),
            task.runtime.padEnd(RUNTIME_PAD),
            formatTaskStatusCell(task.status, rich),
            task.deliveryStatus.padEnd(DELIVERY_PAD),
            shortToken(task.runId, RUN_PAD).padEnd(RUN_PAD),
            truncate((0, string_coerce_js_1.normalizeOptionalString)(task.childSessionKey) || "n/a", 36).padEnd(36),
            summary,
        ].join(" ");
        lines.push(line.trimEnd());
    }
    return lines;
}
function formatTaskListSummary(tasks) {
    const summary = (0, task_registry_summary_js_1.summarizeTaskRecords)(tasks);
    return `${summary.byStatus.queued} queued · ${summary.byStatus.running} running · ${summary.failures} issues`;
}
function formatAgeMs(ageMs) {
    if (typeof ageMs !== "number" || ageMs < 1000) {
        return "fresh";
    }
    const totalSeconds = Math.floor(ageMs / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    if (days > 0) {
        return `${days}d${hours}h`;
    }
    if (hours > 0) {
        return `${hours}h${minutes}m`;
    }
    if (minutes > 0) {
        return `${minutes}m`;
    }
    return `${totalSeconds}s`;
}
function compareSystemAuditFindings(left, right) {
    const severityRank = (severity) => (severity === "error" ? 0 : 1);
    const severityDiff = severityRank(left.severity) - severityRank(right.severity);
    if (severityDiff !== 0) {
        return severityDiff;
    }
    const leftAge = left.ageMs ?? -1;
    const rightAge = right.ageMs ?? -1;
    if (leftAge !== rightAge) {
        return rightAge - leftAge;
    }
    const leftCreatedAt = left.task?.createdAt ?? left.flow?.createdAt ?? 0;
    const rightCreatedAt = right.task?.createdAt ?? right.flow?.createdAt ?? 0;
    return leftCreatedAt - rightCreatedAt;
}
function formatAuditRows(findings, rich) {
    const header = [
        "Scope".padEnd(8),
        "Severity".padEnd(8),
        "Code".padEnd(22),
        "Item".padEnd(ID_PAD),
        "Status".padEnd(STATUS_PAD),
        "Age".padEnd(8),
        "Detail",
    ].join(" ");
    const lines = [rich ? theme_js_1.theme.heading(header) : header];
    for (const finding of findings) {
        const severity = finding.severity.padEnd(8);
        const status = formatTaskStatusCell(finding.status ?? "n/a", rich);
        const severityCell = !rich
            ? severity
            : finding.severity === "error"
                ? theme_js_1.theme.error(severity)
                : theme_js_1.theme.warn(severity);
        const scope = finding.kind === "task" ? "Task" : "TaskFlow";
        lines.push([
            scope.padEnd(8),
            severityCell,
            finding.code.padEnd(22),
            shortToken(finding.token).padEnd(ID_PAD),
            status,
            formatAgeMs(finding.ageMs).padEnd(8),
            truncate(finding.detail, 88),
        ]
            .join(" ")
            .trimEnd());
    }
    return lines;
}
function toSystemAuditFindings(params) {
    const taskFindings = (0, task_registry_audit_js_1.listTaskAuditFindings)();
    const flowFindings = (0, task_flow_registry_audit_js_1.listTaskFlowAuditFindings)();
    const allFindings = [
        ...taskFindings.map((finding) => ({
            kind: "task",
            severity: finding.severity,
            code: finding.code,
            detail: finding.detail,
            ageMs: finding.ageMs,
            status: finding.task.status,
            token: finding.task.taskId,
            task: finding.task,
        })),
        ...flowFindings.map((finding) => ({
            kind: "task_flow",
            severity: finding.severity,
            code: finding.code,
            detail: finding.detail,
            ageMs: finding.ageMs,
            status: finding.flow?.status ?? "n/a",
            token: finding.flow?.flowId,
            ...(finding.flow ? { flow: finding.flow } : {}),
        })),
    ];
    const filteredFindings = allFindings
        .filter((finding) => {
        if (params.severityFilter && finding.severity !== params.severityFilter) {
            return false;
        }
        if (params.codeFilter && finding.code !== params.codeFilter) {
            return false;
        }
        return true;
    })
        .toSorted(compareSystemAuditFindings);
    const sortedAllFindings = [...allFindings].toSorted(compareSystemAuditFindings);
    return {
        allFindings: sortedAllFindings,
        filteredFindings,
        taskFindings,
        flowFindings,
        summary: {
            total: sortedAllFindings.length,
            errors: sortedAllFindings.filter((finding) => finding.severity === "error").length,
            warnings: sortedAllFindings.filter((finding) => finding.severity !== "error").length,
            tasks: (0, task_registry_audit_js_1.summarizeTaskAuditFindings)(taskFindings),
            taskFlows: (0, task_flow_registry_audit_js_1.summarizeTaskFlowAuditFindings)(flowFindings),
        },
    };
}
async function tasksListCommand(opts, runtime) {
    const runtimeFilter = opts.runtime?.trim();
    const statusFilter = opts.status?.trim();
    const tasks = (0, task_registry_reconcile_js_1.reconcileInspectableTasks)().filter((task) => {
        if (runtimeFilter && task.runtime !== runtimeFilter) {
            return false;
        }
        if (statusFilter && task.status !== statusFilter) {
            return false;
        }
        return true;
    });
    if (opts.json) {
        runtime.log(JSON.stringify({
            count: tasks.length,
            runtime: runtimeFilter ?? null,
            status: statusFilter ?? null,
            tasks,
        }, null, 2));
        return;
    }
    runtime.log(info(`Background tasks: ${tasks.length}`));
    runtime.log(info(`Task pressure: ${formatTaskListSummary(tasks)}`));
    if (runtimeFilter) {
        runtime.log(info(`Runtime filter: ${runtimeFilter}`));
    }
    if (statusFilter) {
        runtime.log(info(`Status filter: ${statusFilter}`));
    }
    if (tasks.length === 0) {
        runtime.log("No background tasks found.");
        return;
    }
    const rich = (0, theme_js_1.isRich)();
    for (const line of formatTaskRows(tasks, rich)) {
        runtime.log(line);
    }
}
async function tasksShowCommand(opts, runtime) {
    const task = (0, task_registry_reconcile_js_1.reconcileTaskLookupToken)(opts.lookup);
    if (!task) {
        runtime.error(`Task not found: ${opts.lookup}`);
        runtime.exit(1);
        return;
    }
    if (opts.json) {
        runtime.log(JSON.stringify(task, null, 2));
        return;
    }
    const lines = [
        "Background task:",
        `taskId: ${task.taskId}`,
        `kind: ${task.runtime}`,
        `sourceId: ${task.sourceId ?? "n/a"}`,
        `status: ${task.status}`,
        `result: ${task.terminalOutcome ?? "n/a"}`,
        `delivery: ${task.deliveryStatus}`,
        `notify: ${task.notifyPolicy}`,
        `ownerKey: ${task.ownerKey}`,
        `childSessionKey: ${task.childSessionKey ?? "n/a"}`,
        `parentTaskId: ${task.parentTaskId ?? "n/a"}`,
        `agentId: ${task.agentId ?? "n/a"}`,
        `runId: ${task.runId ?? "n/a"}`,
        `label: ${task.label ?? "n/a"}`,
        `task: ${task.task}`,
        `createdAt: ${new Date(task.createdAt).toISOString()}`,
        `startedAt: ${task.startedAt ? new Date(task.startedAt).toISOString() : "n/a"}`,
        `endedAt: ${task.endedAt ? new Date(task.endedAt).toISOString() : "n/a"}`,
        `lastEventAt: ${task.lastEventAt ? new Date(task.lastEventAt).toISOString() : "n/a"}`,
        `cleanupAfter: ${task.cleanupAfter ? new Date(task.cleanupAfter).toISOString() : "n/a"}`,
        ...(task.error ? [`error: ${task.error}`] : []),
        ...(task.progressSummary ? [`progressSummary: ${task.progressSummary}`] : []),
        ...(task.terminalSummary ? [`terminalSummary: ${task.terminalSummary}`] : []),
    ];
    for (const line of lines) {
        runtime.log(line);
    }
}
async function tasksNotifyCommand(opts, runtime) {
    const task = (0, task_registry_reconcile_js_1.reconcileTaskLookupToken)(opts.lookup);
    if (!task) {
        runtime.error(`Task not found: ${opts.lookup}`);
        runtime.exit(1);
        return;
    }
    const updated = (0, runtime_internal_js_1.updateTaskNotifyPolicyById)({
        taskId: task.taskId,
        notifyPolicy: opts.notify,
    });
    if (!updated) {
        runtime.error(`Task not found: ${opts.lookup}`);
        runtime.exit(1);
        return;
    }
    runtime.log(`Updated ${updated.taskId} notify policy to ${updated.notifyPolicy}.`);
}
async function tasksCancelCommand(opts, runtime) {
    const task = (0, task_registry_reconcile_js_1.reconcileTaskLookupToken)(opts.lookup);
    if (!task) {
        runtime.error(`Task not found: ${opts.lookup}`);
        runtime.exit(1);
        return;
    }
    const result = await (0, runtime_internal_js_1.cancelTaskById)({
        cfg: await loadTaskCancelConfig(),
        taskId: task.taskId,
    });
    if (!result.found) {
        runtime.error(result.reason ?? `Task not found: ${opts.lookup}`);
        runtime.exit(1);
        return;
    }
    if (!result.cancelled) {
        runtime.error(result.reason ?? `Could not cancel task: ${opts.lookup}`);
        runtime.exit(1);
        return;
    }
    const updated = (0, runtime_internal_js_1.getTaskById)(task.taskId);
    runtime.log(`Cancelled ${updated?.taskId ?? task.taskId} (${updated?.runtime ?? task.runtime})${updated?.runId ? ` run ${updated.runId}` : ""}.`);
}
async function tasksAuditCommand(opts, runtime) {
    const severityFilter = opts.severity?.trim();
    const codeFilter = opts.code?.trim();
    const { allFindings, filteredFindings, taskFindings, summary } = toSystemAuditFindings({
        severityFilter,
        codeFilter,
    });
    const limit = typeof opts.limit === "number" && opts.limit > 0 ? opts.limit : undefined;
    const displayed = limit ? filteredFindings.slice(0, limit) : filteredFindings;
    if (opts.json) {
        const legacySummary = (0, task_registry_audit_js_1.summarizeTaskAuditFindings)(taskFindings);
        runtime.log(JSON.stringify({
            count: allFindings.length,
            filteredCount: filteredFindings.length,
            displayed: displayed.length,
            filters: {
                severity: severityFilter ?? null,
                code: codeFilter ?? null,
                limit: limit ?? null,
            },
            summary: {
                ...legacySummary,
                taskFlows: summary.taskFlows,
                combined: {
                    total: summary.total,
                    errors: summary.errors,
                    warnings: summary.warnings,
                },
            },
            findings: displayed,
        }, null, 2));
        return;
    }
    runtime.log(info(`Tasks audit: ${summary.total} findings · ${summary.errors} errors · ${summary.warnings} warnings`));
    if (severityFilter || codeFilter) {
        runtime.log(info(`Showing ${filteredFindings.length} matching findings.`));
    }
    if (severityFilter) {
        runtime.log(info(`Severity filter: ${severityFilter}`));
    }
    if (codeFilter) {
        runtime.log(info(`Code filter: ${codeFilter}`));
    }
    if (limit) {
        runtime.log(info(`Limit: ${limit}`));
    }
    runtime.log(info(`Task findings: ${summary.tasks.total} · TaskFlow findings: ${summary.taskFlows.total}`));
    if (displayed.length === 0) {
        runtime.log("No tasks audit findings.");
        return;
    }
    const rich = (0, theme_js_1.isRich)();
    for (const line of formatAuditRows(displayed, rich)) {
        runtime.log(line);
    }
}
async function tasksMaintenanceCommand(opts, runtime) {
    const auditBefore = (0, task_registry_maintenance_js_1.getInspectableTaskAuditSummary)();
    const flowAuditBefore = (0, task_flow_registry_maintenance_js_1.getInspectableTaskFlowAuditSummary)();
    const taskMaintenance = opts.apply
        ? await (0, task_registry_maintenance_js_1.runTaskRegistryMaintenance)()
        : (0, task_registry_maintenance_js_1.previewTaskRegistryMaintenance)();
    const flowMaintenance = opts.apply
        ? await (0, task_flow_registry_maintenance_js_1.runTaskFlowRegistryMaintenance)()
        : (0, task_flow_registry_maintenance_js_1.previewTaskFlowRegistryMaintenance)();
    const summary = (0, task_registry_maintenance_js_1.getInspectableTaskRegistrySummary)();
    const auditAfter = opts.apply ? (0, task_registry_maintenance_js_1.getInspectableTaskAuditSummary)() : auditBefore;
    const flowAuditAfter = opts.apply ? (0, task_flow_registry_maintenance_js_1.getInspectableTaskFlowAuditSummary)() : flowAuditBefore;
    if (opts.json) {
        runtime.log(JSON.stringify({
            mode: opts.apply ? "apply" : "preview",
            maintenance: {
                tasks: taskMaintenance,
                taskFlows: flowMaintenance,
            },
            tasks: summary,
            auditBefore: {
                ...auditBefore,
                taskFlows: flowAuditBefore,
            },
            auditAfter: {
                ...auditAfter,
                taskFlows: flowAuditAfter,
            },
        }, null, 2));
        return;
    }
    runtime.log(info(`Tasks maintenance (${opts.apply ? "applied" : "preview"}): tasks ${taskMaintenance.reconciled} reconcile · ${taskMaintenance.cleanupStamped} cleanup stamp · ${taskMaintenance.pruned} prune; task-flows ${flowMaintenance.reconciled} reconcile · ${flowMaintenance.pruned} prune`));
    runtime.log(info(`${opts.apply ? "Tasks health after apply" : "Tasks health"}: ${summary.byStatus.queued} queued · ${summary.byStatus.running} running · ${auditAfter.errors + flowAuditAfter.errors} audit errors · ${auditAfter.warnings + flowAuditAfter.warnings} audit warnings`));
    if (opts.apply) {
        runtime.log(info(`Tasks health before apply: ${auditBefore.errors + flowAuditBefore.errors} audit errors · ${auditBefore.warnings + flowAuditBefore.warnings} audit warnings`));
    }
    if (!opts.apply) {
        runtime.log("Dry run only. Re-run with `openclaw tasks maintenance --apply` to write changes.");
    }
}
