"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sessionsCleanupCommand = sessionsCleanupCommand;
const node_fs_1 = __importDefault(require("node:fs"));
const config_js_1 = require("../config/config.js");
const sessions_js_1 = require("../config/sessions.js");
const runtime_js_1 = require("../runtime.js");
const theme_js_1 = require("../terminal/theme.js");
const session_store_targets_js_1 = require("./session-store-targets.js");
const sessions_display_model_js_1 = require("./sessions-display-model.js");
const sessions_table_js_1 = require("./sessions-table.js");
const ACTION_PAD = 12;
function resolveSessionCleanupAction(params) {
    if (params.missingKeys.has(params.key)) {
        return "prune-missing";
    }
    if (params.staleKeys.has(params.key)) {
        return "prune-stale";
    }
    if (params.cappedKeys.has(params.key)) {
        return "cap-overflow";
    }
    if (params.budgetEvictedKeys.has(params.key)) {
        return "evict-budget";
    }
    return "keep";
}
function formatCleanupActionCell(action, rich) {
    const label = action.padEnd(ACTION_PAD);
    if (!rich) {
        return label;
    }
    if (action === "keep") {
        return theme_js_1.theme.muted(label);
    }
    if (action === "prune-missing") {
        return theme_js_1.theme.error(label);
    }
    if (action === "prune-stale") {
        return theme_js_1.theme.warn(label);
    }
    if (action === "cap-overflow") {
        return theme_js_1.theme.accentBright(label);
    }
    return theme_js_1.theme.error(label);
}
function buildActionRows(params) {
    return (0, sessions_table_js_1.toSessionDisplayRows)(params.beforeStore).map((row) => ({
        ...row,
        action: resolveSessionCleanupAction({
            key: row.key,
            missingKeys: params.missingKeys,
            staleKeys: params.staleKeys,
            cappedKeys: params.cappedKeys,
            budgetEvictedKeys: params.budgetEvictedKeys,
        }),
    }));
}
function pruneMissingTranscriptEntries(params) {
    const sessionPathOpts = (0, sessions_js_1.resolveSessionFilePathOptions)({
        storePath: params.storePath,
    });
    let removed = 0;
    for (const [key, entry] of Object.entries(params.store)) {
        if (!entry?.sessionId) {
            continue;
        }
        const transcriptPath = (0, sessions_js_1.resolveSessionFilePath)(entry.sessionId, entry, sessionPathOpts);
        if (!node_fs_1.default.existsSync(transcriptPath)) {
            delete params.store[key];
            removed += 1;
            params.onPruned?.(key);
        }
    }
    return removed;
}
async function previewStoreCleanup(params) {
    const maintenance = (0, sessions_js_1.resolveMaintenanceConfig)();
    const beforeStore = (0, sessions_js_1.loadSessionStore)(params.target.storePath, { skipCache: true });
    const previewStore = structuredClone(beforeStore);
    const staleKeys = new Set();
    const cappedKeys = new Set();
    const missingKeys = new Set();
    const missing = params.fixMissing === true
        ? pruneMissingTranscriptEntries({
            store: previewStore,
            storePath: params.target.storePath,
            onPruned: (key) => {
                missingKeys.add(key);
            },
        })
        : 0;
    const pruned = (0, sessions_js_1.pruneStaleEntries)(previewStore, maintenance.pruneAfterMs, {
        log: false,
        onPruned: ({ key }) => {
            staleKeys.add(key);
        },
    });
    const capped = (0, sessions_js_1.capEntryCount)(previewStore, maintenance.maxEntries, {
        log: false,
        onCapped: ({ key }) => {
            cappedKeys.add(key);
        },
    });
    const beforeBudgetStore = structuredClone(previewStore);
    const diskBudget = await (0, sessions_js_1.enforceSessionDiskBudget)({
        store: previewStore,
        storePath: params.target.storePath,
        activeSessionKey: params.activeKey,
        maintenance,
        warnOnly: false,
        dryRun: true,
    });
    const budgetEvictedKeys = new Set();
    for (const key of Object.keys(beforeBudgetStore)) {
        if (!Object.hasOwn(previewStore, key)) {
            budgetEvictedKeys.add(key);
        }
    }
    const beforeCount = Object.keys(beforeStore).length;
    const afterPreviewCount = Object.keys(previewStore).length;
    const wouldMutate = missing > 0 ||
        pruned > 0 ||
        capped > 0 ||
        (diskBudget?.removedEntries ?? 0) > 0 ||
        (diskBudget?.removedFiles ?? 0) > 0;
    const summary = {
        agentId: params.target.agentId,
        storePath: params.target.storePath,
        mode: params.mode,
        dryRun: params.dryRun,
        beforeCount,
        afterCount: afterPreviewCount,
        missing,
        pruned,
        capped,
        diskBudget,
        wouldMutate,
    };
    return {
        summary,
        actionRows: buildActionRows({
            beforeStore,
            staleKeys,
            cappedKeys,
            budgetEvictedKeys,
            missingKeys,
        }),
    };
}
function renderStoreDryRunPlan(params) {
    const rich = (0, theme_js_1.isRich)();
    if (params.showAgentHeader) {
        params.runtime.log(`Agent: ${params.summary.agentId}`);
    }
    params.runtime.log(`Session store: ${params.summary.storePath}`);
    params.runtime.log(`Maintenance mode: ${params.summary.mode}`);
    params.runtime.log(`Entries: ${params.summary.beforeCount} -> ${params.summary.afterCount} (remove ${params.summary.beforeCount - params.summary.afterCount})`);
    params.runtime.log(`Would prune missing transcripts: ${params.summary.missing}`);
    params.runtime.log(`Would prune stale: ${params.summary.pruned}`);
    params.runtime.log(`Would cap overflow: ${params.summary.capped}`);
    if (params.summary.diskBudget) {
        params.runtime.log(`Would enforce disk budget: ${params.summary.diskBudget.totalBytesBefore} -> ${params.summary.diskBudget.totalBytesAfter} bytes (files ${params.summary.diskBudget.removedFiles}, entries ${params.summary.diskBudget.removedEntries})`);
    }
    if (params.actionRows.length === 0) {
        return;
    }
    params.runtime.log("");
    params.runtime.log("Planned session actions:");
    const header = [
        "Action".padEnd(ACTION_PAD),
        "Key".padEnd(sessions_table_js_1.SESSION_KEY_PAD),
        "Age".padEnd(sessions_table_js_1.SESSION_AGE_PAD),
        "Model".padEnd(sessions_table_js_1.SESSION_MODEL_PAD),
        "Flags",
    ].join(" ");
    params.runtime.log(rich ? theme_js_1.theme.heading(header) : header);
    for (const actionRow of params.actionRows) {
        const model = (0, sessions_display_model_js_1.resolveSessionDisplayModel)(params.cfg, actionRow);
        const line = [
            formatCleanupActionCell(actionRow.action, rich),
            (0, sessions_table_js_1.formatSessionKeyCell)(actionRow.key, rich),
            (0, sessions_table_js_1.formatSessionAgeCell)(actionRow.updatedAt, rich),
            (0, sessions_table_js_1.formatSessionModelCell)(model, rich),
            (0, sessions_table_js_1.formatSessionFlagsCell)(actionRow, rich),
        ].join(" ");
        params.runtime.log(line.trimEnd());
    }
}
async function sessionsCleanupCommand(opts, runtime) {
    const cfg = (0, config_js_1.loadConfig)();
    const displayDefaults = (0, sessions_display_model_js_1.resolveSessionDisplayDefaults)(cfg);
    const mode = opts.enforce ? "enforce" : (0, sessions_js_1.resolveMaintenanceConfig)().mode;
    const targets = (0, session_store_targets_js_1.resolveSessionStoreTargetsOrExit)({
        cfg,
        opts: {
            store: opts.store,
            agent: opts.agent,
            allAgents: opts.allAgents,
        },
        runtime,
    });
    if (!targets) {
        return;
    }
    const previewResults = [];
    for (const target of targets) {
        const result = await previewStoreCleanup({
            target,
            mode,
            dryRun: Boolean(opts.dryRun),
            activeKey: opts.activeKey,
            fixMissing: Boolean(opts.fixMissing),
        });
        previewResults.push(result);
    }
    if (opts.dryRun) {
        if (opts.json) {
            if (previewResults.length === 1) {
                (0, runtime_js_1.writeRuntimeJson)(runtime, previewResults[0]?.summary ?? {});
                return;
            }
            (0, runtime_js_1.writeRuntimeJson)(runtime, {
                allAgents: true,
                mode,
                dryRun: true,
                stores: previewResults.map((result) => result.summary),
            });
            return;
        }
        for (let i = 0; i < previewResults.length; i += 1) {
            const result = previewResults[i];
            if (i > 0) {
                runtime.log("");
            }
            renderStoreDryRunPlan({
                cfg,
                summary: result.summary,
                actionRows: result.actionRows,
                displayDefaults,
                runtime,
                showAgentHeader: previewResults.length > 1,
            });
        }
        return;
    }
    const appliedSummaries = [];
    for (const target of targets) {
        const appliedReportRef = {
            current: null,
        };
        const missingApplied = await (0, sessions_js_1.updateSessionStore)(target.storePath, async (store) => {
            if (!opts.fixMissing) {
                return 0;
            }
            return pruneMissingTranscriptEntries({
                store,
                storePath: target.storePath,
            });
        }, {
            activeSessionKey: opts.activeKey,
            maintenanceOverride: {
                mode,
            },
            onMaintenanceApplied: (report) => {
                appliedReportRef.current = report;
            },
        });
        const afterStore = (0, sessions_js_1.loadSessionStore)(target.storePath, { skipCache: true });
        const preview = previewResults.find((result) => result.summary.storePath === target.storePath);
        const appliedReport = appliedReportRef.current;
        const summary = appliedReport === null
            ? {
                ...(preview?.summary ?? {
                    agentId: target.agentId,
                    storePath: target.storePath,
                    mode,
                    dryRun: false,
                    beforeCount: 0,
                    afterCount: 0,
                    missing: 0,
                    pruned: 0,
                    capped: 0,
                    diskBudget: null,
                    wouldMutate: false,
                }),
                dryRun: false,
                applied: true,
                appliedCount: Object.keys(afterStore).length,
            }
            : {
                agentId: target.agentId,
                storePath: target.storePath,
                mode: appliedReport.mode,
                dryRun: false,
                beforeCount: appliedReport.beforeCount,
                afterCount: appliedReport.afterCount,
                missing: missingApplied,
                pruned: appliedReport.pruned,
                capped: appliedReport.capped,
                diskBudget: appliedReport.diskBudget,
                wouldMutate: missingApplied > 0 ||
                    appliedReport.pruned > 0 ||
                    appliedReport.capped > 0 ||
                    (appliedReport.diskBudget?.removedEntries ?? 0) > 0 ||
                    (appliedReport.diskBudget?.removedFiles ?? 0) > 0,
                applied: true,
                appliedCount: Object.keys(afterStore).length,
            };
        appliedSummaries.push(summary);
    }
    if (opts.json) {
        if (appliedSummaries.length === 1) {
            (0, runtime_js_1.writeRuntimeJson)(runtime, appliedSummaries[0] ?? {});
            return;
        }
        (0, runtime_js_1.writeRuntimeJson)(runtime, {
            allAgents: true,
            mode,
            dryRun: false,
            stores: appliedSummaries,
        });
        return;
    }
    for (let i = 0; i < appliedSummaries.length; i += 1) {
        const summary = appliedSummaries[i];
        if (i > 0) {
            runtime.log("");
        }
        if (appliedSummaries.length > 1) {
            runtime.log(`Agent: ${summary.agentId}`);
        }
        runtime.log(`Session store: ${summary.storePath}`);
        runtime.log(`Applied maintenance. Current entries: ${summary.appliedCount ?? 0}`);
    }
}
