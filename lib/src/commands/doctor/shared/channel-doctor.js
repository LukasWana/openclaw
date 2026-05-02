"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runChannelDoctorConfigSequences = runChannelDoctorConfigSequences;
exports.collectChannelDoctorCompatibilityMutations = collectChannelDoctorCompatibilityMutations;
exports.collectChannelDoctorStaleConfigMutations = collectChannelDoctorStaleConfigMutations;
exports.collectChannelDoctorPreviewWarnings = collectChannelDoctorPreviewWarnings;
exports.collectChannelDoctorMutableAllowlistWarnings = collectChannelDoctorMutableAllowlistWarnings;
exports.collectChannelDoctorRepairMutations = collectChannelDoctorRepairMutations;
exports.collectChannelDoctorEmptyAllowlistExtraWarnings = collectChannelDoctorEmptyAllowlistExtraWarnings;
exports.shouldSkipChannelDoctorDefaultEmptyGroupAllowlistWarning = shouldSkipChannelDoctorDefaultEmptyGroupAllowlistWarning;
const bundled_js_1 = require("../../../channels/plugins/bundled.js");
const registry_js_1 = require("../../../channels/plugins/registry.js");
function collectConfiguredChannelIds(cfg) {
    const channels = cfg.channels && typeof cfg.channels === "object" && !Array.isArray(cfg.channels)
        ? cfg.channels
        : null;
    if (!channels) {
        return [];
    }
    return Object.keys(channels)
        .filter((channelId) => channelId !== "defaults")
        .toSorted();
}
function safeListActiveChannelPlugins() {
    try {
        return (0, registry_js_1.listChannelPlugins)();
    }
    catch {
        return [];
    }
}
function safeListBundledChannelPlugins() {
    try {
        return (0, bundled_js_1.listBundledChannelPlugins)();
    }
    catch {
        return [];
    }
}
function listChannelDoctorEntries(channelIds) {
    const byId = new Map();
    const selectedIds = channelIds ? new Set(channelIds) : null;
    const plugins = selectedIds
        ? [...selectedIds].flatMap((id) => {
            let activeOrBundledPlugin;
            try {
                activeOrBundledPlugin = (0, registry_js_1.getChannelPlugin)(id);
            }
            catch {
                activeOrBundledPlugin = undefined;
            }
            if (activeOrBundledPlugin?.doctor) {
                return [activeOrBundledPlugin];
            }
            const bundledPlugin = (0, bundled_js_1.getBundledChannelPlugin)(id);
            return bundledPlugin ? [bundledPlugin] : [];
        })
        : [...safeListActiveChannelPlugins(), ...safeListBundledChannelPlugins()];
    for (const plugin of plugins) {
        if (!plugin.doctor) {
            continue;
        }
        const existing = byId.get(plugin.id);
        if (!existing) {
            byId.set(plugin.id, { channelId: plugin.id, doctor: plugin.doctor });
        }
    }
    return [...byId.values()];
}
async function runChannelDoctorConfigSequences(params) {
    const changeNotes = [];
    const warningNotes = [];
    for (const entry of listChannelDoctorEntries(collectConfiguredChannelIds(params.cfg))) {
        const result = await entry.doctor.runConfigSequence?.(params);
        if (!result) {
            continue;
        }
        changeNotes.push(...result.changeNotes);
        warningNotes.push(...result.warningNotes);
    }
    return { changeNotes, warningNotes };
}
function collectChannelDoctorCompatibilityMutations(cfg) {
    const channelIds = collectConfiguredChannelIds(cfg);
    if (channelIds.length === 0) {
        return [];
    }
    const mutations = [];
    let nextCfg = cfg;
    for (const entry of listChannelDoctorEntries(channelIds)) {
        const mutation = entry.doctor.normalizeCompatibilityConfig?.({ cfg: nextCfg });
        if (!mutation || mutation.changes.length === 0) {
            continue;
        }
        mutations.push(mutation);
        nextCfg = mutation.config;
    }
    return mutations;
}
async function collectChannelDoctorStaleConfigMutations(cfg) {
    const mutations = [];
    let nextCfg = cfg;
    for (const entry of listChannelDoctorEntries(collectConfiguredChannelIds(cfg))) {
        const mutation = await entry.doctor.cleanStaleConfig?.({ cfg: nextCfg });
        if (!mutation || mutation.changes.length === 0) {
            continue;
        }
        mutations.push(mutation);
        nextCfg = mutation.config;
    }
    return mutations;
}
async function collectChannelDoctorPreviewWarnings(params) {
    const warnings = [];
    for (const entry of listChannelDoctorEntries(collectConfiguredChannelIds(params.cfg))) {
        const lines = await entry.doctor.collectPreviewWarnings?.(params);
        if (lines?.length) {
            warnings.push(...lines);
        }
    }
    return warnings;
}
async function collectChannelDoctorMutableAllowlistWarnings(params) {
    const warnings = [];
    for (const entry of listChannelDoctorEntries(collectConfiguredChannelIds(params.cfg))) {
        const lines = await entry.doctor.collectMutableAllowlistWarnings?.(params);
        if (lines?.length) {
            warnings.push(...lines);
        }
    }
    return warnings;
}
async function collectChannelDoctorRepairMutations(params) {
    const mutations = [];
    let nextCfg = params.cfg;
    for (const entry of listChannelDoctorEntries(collectConfiguredChannelIds(params.cfg))) {
        const mutation = await entry.doctor.repairConfig?.({
            cfg: nextCfg,
            doctorFixCommand: params.doctorFixCommand,
        });
        if (!mutation || mutation.changes.length === 0) {
            if (mutation?.warnings?.length) {
                mutations.push({ config: nextCfg, changes: [], warnings: mutation.warnings });
            }
            continue;
        }
        mutations.push(mutation);
        nextCfg = mutation.config;
    }
    return mutations;
}
function collectChannelDoctorEmptyAllowlistExtraWarnings(params) {
    const warnings = [];
    for (const entry of listChannelDoctorEntries([params.channelName])) {
        const lines = entry.doctor.collectEmptyAllowlistExtraWarnings?.(params);
        if (lines?.length) {
            warnings.push(...lines);
        }
    }
    return warnings;
}
function shouldSkipChannelDoctorDefaultEmptyGroupAllowlistWarning(params) {
    return listChannelDoctorEntries([params.channelName]).some((entry) => entry.doctor.shouldSkipDefaultEmptyGroupAllowlistWarning?.(params) === true);
}
