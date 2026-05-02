"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePluginSkillDirs = resolvePluginSkillDirs;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const subsystem_js_1 = require("../../logging/subsystem.js");
const config_policy_js_1 = require("../../plugins/config-policy.js");
const manifest_registry_js_1 = require("../../plugins/manifest-registry.js");
const slots_js_1 = require("../../plugins/slots.js");
const scan_paths_js_1 = require("../../security/scan-paths.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("skills");
function buildRegistryPluginIdAliases(registry) {
    return Object.fromEntries(registry.plugins
        .flatMap((record) => [
        ...record.providers
            .filter((providerId) => providerId !== record.id)
            .map((providerId) => [providerId, record.id]),
        ...(record.legacyPluginIds ?? []).map((legacyPluginId) => [legacyPluginId, record.id]),
    ])
        .toSorted(([left], [right]) => left.localeCompare(right)));
}
function createRegistryPluginIdNormalizer(registry) {
    const aliases = buildRegistryPluginIdAliases(registry);
    return (id) => {
        const trimmed = id.trim();
        return aliases[trimmed] ?? trimmed;
    };
}
function resolvePluginSkillDirs(params) {
    const workspaceDir = (params.workspaceDir ?? "").trim();
    if (!workspaceDir) {
        return [];
    }
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        workspaceDir,
        config: params.config,
    });
    if (registry.plugins.length === 0) {
        return [];
    }
    const normalizedPlugins = (0, config_policy_js_1.normalizePluginsConfigWithResolver)(params.config?.plugins, createRegistryPluginIdNormalizer(registry));
    const acpEnabled = params.config?.acp?.enabled !== false;
    const memorySlot = normalizedPlugins.slots.memory;
    let selectedMemoryPluginId = null;
    const seen = new Set();
    const resolved = [];
    for (const record of registry.plugins) {
        if (!record.skills || record.skills.length === 0) {
            continue;
        }
        const activationState = (0, config_policy_js_1.resolveEffectivePluginActivationState)({
            id: record.id,
            origin: record.origin,
            config: normalizedPlugins,
            rootConfig: params.config,
        });
        if (!activationState.activated) {
            continue;
        }
        // ACP router skills should not be attached when ACP is explicitly disabled.
        if (!acpEnabled && record.id === "acpx") {
            continue;
        }
        const memoryDecision = (0, config_policy_js_1.resolveMemorySlotDecision)({
            id: record.id,
            kind: record.kind,
            slot: memorySlot,
            selectedId: selectedMemoryPluginId,
        });
        if (!memoryDecision.enabled) {
            continue;
        }
        if (memoryDecision.selected && (0, slots_js_1.hasKind)(record.kind, "memory")) {
            selectedMemoryPluginId = record.id;
        }
        for (const raw of record.skills) {
            const trimmed = raw.trim();
            if (!trimmed) {
                continue;
            }
            const candidate = node_path_1.default.resolve(record.rootDir, trimmed);
            if (!node_fs_1.default.existsSync(candidate)) {
                log.warn(`plugin skill path not found (${record.id}): ${candidate}`);
                continue;
            }
            if (!(0, scan_paths_js_1.isPathInsideWithRealpath)(record.rootDir, candidate, { requireRealpath: true })) {
                log.warn(`plugin skill path escapes plugin root (${record.id}): ${candidate}`);
                continue;
            }
            if (seen.has(candidate)) {
                continue;
            }
            seen.add(candidate);
            resolved.push(candidate);
        }
    }
    return resolved;
}
