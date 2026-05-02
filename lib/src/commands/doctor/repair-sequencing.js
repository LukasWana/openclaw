"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runDoctorRepairSequence = runDoctorRepairSequence;
const ansi_js_1 = require("../../terminal/ansi.js");
const allowlist_policy_repair_js_1 = require("./shared/allowlist-policy-repair.js");
const bundled_plugin_load_paths_js_1 = require("./shared/bundled-plugin-load-paths.js");
const channel_doctor_js_1 = require("./shared/channel-doctor.js");
const config_mutation_state_js_1 = require("./shared/config-mutation-state.js");
const empty_allowlist_scan_js_1 = require("./shared/empty-allowlist-scan.js");
const exec_safe_bins_js_1 = require("./shared/exec-safe-bins.js");
const legacy_tools_by_sender_js_1 = require("./shared/legacy-tools-by-sender.js");
const open_policy_allowfrom_js_1 = require("./shared/open-policy-allowfrom.js");
const stale_plugin_config_js_1 = require("./shared/stale-plugin-config.js");
async function runDoctorRepairSequence(params) {
    let state = params.state;
    const changeNotes = [];
    const warningNotes = [];
    const sanitizeLines = (lines) => lines.map((line) => (0, ansi_js_1.sanitizeForLog)(line)).join("\n");
    const applyMutation = (mutation) => {
        if (mutation.changes.length > 0) {
            changeNotes.push(sanitizeLines(mutation.changes));
            state = (0, config_mutation_state_js_1.applyDoctorConfigMutation)({
                state,
                mutation,
                shouldRepair: true,
            });
        }
        if (mutation.warnings && mutation.warnings.length > 0) {
            warningNotes.push(sanitizeLines(mutation.warnings));
        }
    };
    for (const mutation of await (0, channel_doctor_js_1.collectChannelDoctorRepairMutations)({
        cfg: state.candidate,
        doctorFixCommand: params.doctorFixCommand,
    })) {
        applyMutation(mutation);
    }
    applyMutation((0, open_policy_allowfrom_js_1.maybeRepairOpenPolicyAllowFrom)(state.candidate));
    applyMutation((0, bundled_plugin_load_paths_js_1.maybeRepairBundledPluginLoadPaths)(state.candidate, process.env));
    applyMutation((0, stale_plugin_config_js_1.maybeRepairStalePluginConfig)(state.candidate, process.env));
    applyMutation(await (0, allowlist_policy_repair_js_1.maybeRepairAllowlistPolicyAllowFrom)(state.candidate));
    const emptyAllowlistWarnings = (0, empty_allowlist_scan_js_1.scanEmptyAllowlistPolicyWarnings)(state.candidate, {
        doctorFixCommand: params.doctorFixCommand,
        extraWarningsForAccount: channel_doctor_js_1.collectChannelDoctorEmptyAllowlistExtraWarnings,
    });
    if (emptyAllowlistWarnings.length > 0) {
        warningNotes.push(sanitizeLines(emptyAllowlistWarnings));
    }
    applyMutation((0, legacy_tools_by_sender_js_1.maybeRepairLegacyToolsBySenderKeys)(state.candidate));
    applyMutation((0, exec_safe_bins_js_1.maybeRepairExecSafeBinProfiles)(state.candidate));
    return { state, changeNotes, warningNotes };
}
