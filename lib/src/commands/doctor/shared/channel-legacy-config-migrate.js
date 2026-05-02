"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyChannelDoctorCompatibilityMigrations = applyChannelDoctorCompatibilityMigrations;
const bootstrap_registry_js_1 = require("../../../channels/plugins/bootstrap-registry.js");
const doctor_contract_api_js_1 = require("../../../channels/plugins/doctor-contract-api.js");
const doctor_contract_registry_js_1 = require("../../../plugins/doctor-contract-registry.js");
const legacy_config_record_shared_js_1 = require("./legacy-config-record-shared.js");
function collectRelevantDoctorChannelIds(raw) {
    const channels = (0, legacy_config_record_shared_js_1.isRecord)(raw) && (0, legacy_config_record_shared_js_1.isRecord)(raw.channels) ? raw.channels : null;
    if (!channels) {
        return [];
    }
    return Object.keys(channels)
        .filter((channelId) => channelId !== "defaults")
        .toSorted();
}
function resolveBundledChannelCompatibilityNormalizer(channelId) {
    const contractNormalizer = (0, doctor_contract_api_js_1.loadBundledChannelDoctorContractApi)(channelId)?.normalizeCompatibilityConfig;
    if (typeof contractNormalizer === "function") {
        return contractNormalizer;
    }
    return (0, bootstrap_registry_js_1.getBootstrapChannelPlugin)(channelId)?.doctor?.normalizeCompatibilityConfig;
}
function applyChannelDoctorCompatibilityMigrations(cfg) {
    let nextCfg = cfg;
    const changes = [];
    const unresolvedChannelIds = [];
    for (const channelId of collectRelevantDoctorChannelIds(cfg)) {
        const normalizeCompatibilityConfig = resolveBundledChannelCompatibilityNormalizer(channelId);
        if (!normalizeCompatibilityConfig) {
            unresolvedChannelIds.push(channelId);
            continue;
        }
        const mutation = normalizeCompatibilityConfig({ cfg: nextCfg });
        if (!mutation || mutation.changes.length === 0) {
            continue;
        }
        nextCfg = mutation.config;
        changes.push(...mutation.changes);
    }
    if (unresolvedChannelIds.length > 0) {
        const compat = (0, doctor_contract_registry_js_1.applyPluginDoctorCompatibilityMigrations)(nextCfg, {
            pluginIds: unresolvedChannelIds,
        });
        nextCfg = compat.config;
        changes.push(...compat.changes);
    }
    return {
        next: nextCfg,
        changes,
    };
}
