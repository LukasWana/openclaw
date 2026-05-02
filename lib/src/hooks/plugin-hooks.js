"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePluginHookDirs = resolvePluginHookDirs;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const subsystem_js_1 = require("../logging/subsystem.js");
const config_state_js_1 = require("../plugins/config-state.js");
const manifest_registry_js_1 = require("../plugins/manifest-registry.js");
const slots_js_1 = require("../plugins/slots.js");
const scan_paths_js_1 = require("../security/scan-paths.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("hooks");
function resolvePluginHookDirs(params) {
    const workspaceDir = (params.workspaceDir ?? "").trim();
    if (!workspaceDir) {
        return [];
    }
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        workspaceDir,
        config: params.config,
        // Hook discovery should reflect freshly written bundle manifests immediately.
        cache: false,
    });
    if (registry.plugins.length === 0) {
        return [];
    }
    const normalizedPlugins = (0, config_state_js_1.normalizePluginsConfig)(params.config?.plugins);
    const memorySlot = normalizedPlugins.slots.memory;
    let selectedMemoryPluginId = null;
    const seen = new Set();
    const resolved = [];
    for (const record of registry.plugins) {
        if (!record.hooks || record.hooks.length === 0) {
            continue;
        }
        const activationState = (0, config_state_js_1.resolveEffectivePluginActivationState)({
            id: record.id,
            origin: record.origin,
            config: normalizedPlugins,
            rootConfig: params.config,
        });
        if (!activationState.activated) {
            continue;
        }
        const memoryDecision = (0, config_state_js_1.resolveMemorySlotDecision)({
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
        for (const raw of record.hooks) {
            const trimmed = raw.trim();
            if (!trimmed) {
                continue;
            }
            const candidate = node_path_1.default.resolve(record.rootDir, trimmed);
            if (!node_fs_1.default.existsSync(candidate)) {
                log.warn(`plugin hook path not found (${record.id}): ${candidate}`);
                continue;
            }
            if (!(0, scan_paths_js_1.isPathInsideWithRealpath)(record.rootDir, candidate, { requireRealpath: true })) {
                log.warn(`plugin hook path escapes plugin root (${record.id}): ${candidate}`);
                continue;
            }
            if (seen.has(candidate)) {
                continue;
            }
            seen.add(candidate);
            resolved.push({
                dir: candidate,
                pluginId: record.id,
            });
        }
    }
    return resolved;
}
