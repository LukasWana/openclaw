"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadAndMaybeMigrateDoctorConfig = loadAndMaybeMigrateDoctorConfig;
const command_format_js_1 = require("../cli/command-format.js");
const legacy_js_1 = require("../config/legacy.js");
const paths_js_1 = require("../config/paths.js");
const plugin_auto_enable_js_1 = require("../config/plugin-auto-enable.js");
const doctor_contract_registry_js_1 = require("../plugins/doctor-contract-registry.js");
const note_js_1 = require("../terminal/note.js");
const doctor_config_analysis_js_1 = require("./doctor-config-analysis.js");
const doctor_config_preflight_js_1 = require("./doctor-config-preflight.js");
const doctor_legacy_config_js_1 = require("./doctor-legacy-config.js");
const emit_notes_js_1 = require("./doctor/emit-notes.js");
const finalize_config_flow_js_1 = require("./doctor/finalize-config-flow.js");
const repair_sequencing_js_1 = require("./doctor/repair-sequencing.js");
const channel_doctor_js_1 = require("./doctor/shared/channel-doctor.js");
const config_flow_steps_js_1 = require("./doctor/shared/config-flow-steps.js");
const config_mutation_state_js_1 = require("./doctor/shared/config-mutation-state.js");
const default_account_warnings_js_1 = require("./doctor/shared/default-account-warnings.js");
const preview_warnings_js_1 = require("./doctor/shared/preview-warnings.js");
function hasLegacyInternalHookHandlers(raw) {
    const handlers = raw?.hooks?.internal
        ?.handlers;
    return Array.isArray(handlers) && handlers.length > 0;
}
async function loadAndMaybeMigrateDoctorConfig(params) {
    const shouldRepair = params.options.repair === true || params.options.yes === true;
    const preflight = await (0, doctor_config_preflight_js_1.runDoctorConfigPreflight)();
    let snapshot = preflight.snapshot;
    const baseCfg = preflight.baseConfig;
    let cfg = baseCfg;
    let candidate = structuredClone(baseCfg);
    let pendingChanges = false;
    let fixHints = [];
    const doctorFixCommand = (0, command_format_js_1.formatCliCommand)("openclaw doctor --fix");
    const legacyStep = (0, config_flow_steps_js_1.applyLegacyCompatibilityStep)({
        snapshot,
        state: { cfg, candidate, pendingChanges, fixHints },
        shouldRepair,
        doctorFixCommand,
    });
    ({ cfg, candidate, pendingChanges, fixHints } = legacyStep.state);
    const pluginLegacyIssues = snapshot.parsed === snapshot.sourceConfig
        ? []
        : (0, legacy_js_1.findLegacyConfigIssues)(snapshot.parsed, snapshot.parsed, (0, doctor_contract_registry_js_1.listPluginDoctorLegacyConfigRules)({
            pluginIds: (0, doctor_contract_registry_js_1.collectRelevantDoctorPluginIds)(snapshot.parsed),
        }));
    const seenLegacyIssues = new Set(snapshot.legacyIssues.map((issue) => `${issue.path}:${issue.message}`));
    const pluginIssueLines = pluginLegacyIssues
        .filter((issue) => {
        const key = `${issue.path}:${issue.message}`;
        if (seenLegacyIssues.has(key)) {
            return false;
        }
        seenLegacyIssues.add(key);
        return true;
    })
        .map((issue) => `- ${issue.path}: ${issue.message}`);
    const legacyIssueLines = [...legacyStep.issueLines, ...pluginIssueLines];
    if (pluginIssueLines.length > 0 &&
        !shouldRepair &&
        !fixHints.includes(`Run "${doctorFixCommand}" to migrate legacy config keys.`)) {
        fixHints = [...fixHints, `Run "${doctorFixCommand}" to migrate legacy config keys.`];
    }
    if (legacyIssueLines.length > 0) {
        (0, note_js_1.note)(legacyIssueLines.join("\n"), "Legacy config keys detected");
    }
    if (legacyStep.changeLines.length > 0) {
        (0, note_js_1.note)(legacyStep.changeLines.join("\n"), "Doctor changes");
    }
    if (hasLegacyInternalHookHandlers(snapshot.parsed)) {
        (0, note_js_1.note)([
            "- hooks.internal.handlers: legacy inline hook modules are no longer part of the public config surface.",
            "- Migrate each entry to a managed or workspace hook directory with HOOK.md + handler.js, then enable it through hooks.internal.entries.<hookKey> as needed.",
            "- openclaw doctor --fix does not rewrite this shape automatically.",
        ].join("\n"), "Legacy config keys detected");
    }
    const normalized = (0, doctor_legacy_config_js_1.normalizeCompatibilityConfigValues)(candidate);
    if (normalized.changes.length > 0) {
        (0, note_js_1.note)(normalized.changes.join("\n"), "Doctor changes");
        ({ cfg, candidate, pendingChanges, fixHints } = (0, config_mutation_state_js_1.applyDoctorConfigMutation)({
            state: { cfg, candidate, pendingChanges, fixHints },
            mutation: normalized,
            shouldRepair,
            fixHint: `Run "${doctorFixCommand}" to apply these changes.`,
        }));
    }
    const autoEnable = (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({ config: candidate, env: process.env });
    if (autoEnable.changes.length > 0) {
        (0, note_js_1.note)(autoEnable.changes.join("\n"), "Doctor changes");
        ({ cfg, candidate, pendingChanges, fixHints } = (0, config_mutation_state_js_1.applyDoctorConfigMutation)({
            state: { cfg, candidate, pendingChanges, fixHints },
            mutation: autoEnable,
            shouldRepair,
            fixHint: `Run "${doctorFixCommand}" to apply these changes.`,
        }));
    }
    const channelDoctorSequence = await (0, channel_doctor_js_1.runChannelDoctorConfigSequences)({
        cfg: candidate,
        env: process.env,
        shouldRepair,
    });
    (0, emit_notes_js_1.emitDoctorNotes)({
        note: note_js_1.note,
        changeNotes: channelDoctorSequence.changeNotes,
        warningNotes: channelDoctorSequence.warningNotes,
    });
    for (const staleCleanup of await (0, channel_doctor_js_1.collectChannelDoctorStaleConfigMutations)(candidate)) {
        if (staleCleanup.changes.length === 0) {
            continue;
        }
        (0, note_js_1.note)(staleCleanup.changes.join("\n"), "Doctor changes");
        ({ cfg, candidate, pendingChanges, fixHints } = (0, config_mutation_state_js_1.applyDoctorConfigMutation)({
            state: { cfg, candidate, pendingChanges, fixHints },
            mutation: staleCleanup,
            shouldRepair,
            fixHint: `Run "${doctorFixCommand}" to remove stale channel plugin references.`,
        }));
    }
    const missingDefaultAccountBindingWarnings = (0, default_account_warnings_js_1.collectMissingDefaultAccountBindingWarnings)(candidate);
    if (missingDefaultAccountBindingWarnings.length > 0) {
        (0, note_js_1.note)(missingDefaultAccountBindingWarnings.join("\n"), "Doctor warnings");
    }
    const missingExplicitDefaultWarnings = (0, default_account_warnings_js_1.collectMissingExplicitDefaultAccountWarnings)(candidate);
    if (missingExplicitDefaultWarnings.length > 0) {
        (0, note_js_1.note)(missingExplicitDefaultWarnings.join("\n"), "Doctor warnings");
    }
    if (shouldRepair) {
        const repairSequence = await (0, repair_sequencing_js_1.runDoctorRepairSequence)({
            state: { cfg, candidate, pendingChanges, fixHints },
            doctorFixCommand,
        });
        ({ cfg, candidate, pendingChanges, fixHints } = repairSequence.state);
        (0, emit_notes_js_1.emitDoctorNotes)({
            note: note_js_1.note,
            changeNotes: repairSequence.changeNotes,
            warningNotes: repairSequence.warningNotes,
        });
    }
    else {
        (0, emit_notes_js_1.emitDoctorNotes)({
            note: note_js_1.note,
            warningNotes: await (0, preview_warnings_js_1.collectDoctorPreviewWarnings)({
                cfg: candidate,
                doctorFixCommand,
            }),
        });
    }
    const mutableAllowlistWarnings = await (0, channel_doctor_js_1.collectChannelDoctorMutableAllowlistWarnings)({
        cfg: candidate,
    });
    if (mutableAllowlistWarnings.length > 0) {
        (0, note_js_1.note)(mutableAllowlistWarnings.join("\n"), "Doctor warnings");
    }
    const unknownStep = (0, config_flow_steps_js_1.applyUnknownConfigKeyStep)({
        state: { cfg, candidate, pendingChanges, fixHints },
        shouldRepair,
        doctorFixCommand,
    });
    ({ cfg, candidate, pendingChanges, fixHints } = unknownStep.state);
    if (unknownStep.removed.length > 0) {
        const lines = unknownStep.removed.map((path) => `- ${path}`).join("\n");
        (0, note_js_1.note)(lines, shouldRepair ? "Doctor changes" : "Unknown config keys");
    }
    const finalized = await (0, finalize_config_flow_js_1.finalizeDoctorConfigFlow)({
        cfg,
        candidate,
        pendingChanges,
        shouldRepair,
        fixHints,
        confirm: params.confirm,
        note: note_js_1.note,
    });
    cfg = finalized.cfg;
    (0, doctor_config_analysis_js_1.noteOpencodeProviderOverrides)(cfg);
    return {
        cfg,
        path: snapshot.path ?? paths_js_1.CONFIG_PATH,
        shouldWriteConfig: finalized.shouldWriteConfig,
        sourceConfigValid: snapshot.valid,
    };
}
