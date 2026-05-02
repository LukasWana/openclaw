"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyLegacyCompatibilityStep = applyLegacyCompatibilityStep;
exports.applyUnknownConfigKeyStep = applyUnknownConfigKeyStep;
const issue_format_js_1 = require("../../../config/issue-format.js");
const doctor_config_analysis_js_1 = require("../../doctor-config-analysis.js");
const legacy_config_migrate_js_1 = require("./legacy-config-migrate.js");
function applyLegacyCompatibilityStep(params) {
    if (params.snapshot.legacyIssues.length === 0) {
        return {
            state: params.state,
            issueLines: [],
            changeLines: [],
        };
    }
    const issueLines = (0, issue_format_js_1.formatConfigIssueLines)(params.snapshot.legacyIssues, "-");
    const { config: migrated, changes } = (0, legacy_config_migrate_js_1.migrateLegacyConfig)(params.snapshot.parsed);
    if (!migrated) {
        return {
            state: {
                ...params.state,
                pendingChanges: params.state.pendingChanges || params.snapshot.legacyIssues.length > 0,
                fixHints: params.shouldRepair
                    ? params.state.fixHints
                    : [
                        ...params.state.fixHints,
                        `Run "${params.doctorFixCommand}" to migrate legacy config keys.`,
                    ],
            },
            issueLines,
            changeLines: changes,
        };
    }
    return {
        state: {
            // Doctor should keep using the best-effort migrated shape in memory even
            // during preview mode; confirmation only controls whether we write it.
            cfg: migrated,
            candidate: migrated,
            // The read path can normalize legacy config into the snapshot before
            // migrateLegacyConfig emits concrete mutations. Legacy issues still mean
            // the on-disk config needs a doctor --fix path.
            pendingChanges: params.state.pendingChanges || params.snapshot.legacyIssues.length > 0,
            fixHints: params.shouldRepair
                ? params.state.fixHints
                : [
                    ...params.state.fixHints,
                    `Run "${params.doctorFixCommand}" to migrate legacy config keys.`,
                ],
        },
        issueLines,
        changeLines: changes,
    };
}
function applyUnknownConfigKeyStep(params) {
    const unknown = (0, doctor_config_analysis_js_1.stripUnknownConfigKeys)(params.state.candidate);
    if (unknown.removed.length === 0) {
        return { state: params.state, removed: [] };
    }
    return {
        state: {
            cfg: params.shouldRepair ? unknown.config : params.state.cfg,
            candidate: unknown.config,
            pendingChanges: true,
            fixHints: params.shouldRepair
                ? params.state.fixHints
                : [...params.state.fixHints, `Run "${params.doctorFixCommand}" to remove these keys.`],
        },
        removed: unknown.removed,
    };
}
