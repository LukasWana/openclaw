"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.maybePruneSandboxes = maybePruneSandboxes;
const config_js_1 = require("../../config/config.js");
const browser_bridge_js_1 = require("../../plugin-sdk/browser-bridge.js");
const runtime_js_1 = require("../../runtime.js");
const backend_js_1 = require("./backend.js");
const browser_bridges_js_1 = require("./browser-bridges.js");
const docker_backend_js_1 = require("./docker-backend.js");
const registry_js_1 = require("./registry.js");
let lastPruneAtMs = 0;
function shouldPruneSandboxEntry(cfg, now, entry) {
    const idleHours = cfg.prune.idleHours;
    const maxAgeDays = cfg.prune.maxAgeDays;
    if (idleHours === 0 && maxAgeDays === 0) {
        return false;
    }
    const idleMs = now - entry.lastUsedAtMs;
    const ageMs = now - entry.createdAtMs;
    return ((idleHours > 0 && idleMs > idleHours * 60 * 60 * 1000) ||
        (maxAgeDays > 0 && ageMs > maxAgeDays * 24 * 60 * 60 * 1000));
}
async function pruneSandboxRegistryEntries(params) {
    const now = Date.now();
    if (params.cfg.prune.idleHours === 0 && params.cfg.prune.maxAgeDays === 0) {
        return;
    }
    const registry = await params.read();
    for (const entry of registry.entries) {
        if (!shouldPruneSandboxEntry(params.cfg, now, entry)) {
            continue;
        }
        try {
            await params.removeRuntime(entry);
        }
        catch {
            // ignore prune failures
        }
        finally {
            await params.remove(entry.containerName);
            await params.onRemoved?.(entry);
        }
    }
}
async function pruneSandboxContainers(cfg) {
    const config = (0, config_js_1.loadConfig)();
    await pruneSandboxRegistryEntries({
        cfg,
        read: registry_js_1.readRegistry,
        remove: registry_js_1.removeRegistryEntry,
        removeRuntime: async (entry) => {
            const manager = (0, backend_js_1.getSandboxBackendManager)(entry.backendId ?? "docker");
            await manager?.removeRuntime({
                entry,
                config,
            });
        },
    });
}
async function pruneSandboxBrowsers(cfg) {
    const config = (0, config_js_1.loadConfig)();
    await pruneSandboxRegistryEntries({
        cfg,
        read: registry_js_1.readBrowserRegistry,
        remove: registry_js_1.removeBrowserRegistryEntry,
        removeRuntime: async (entry) => {
            await docker_backend_js_1.dockerSandboxBackendManager.removeRuntime({
                entry: {
                    ...entry,
                    backendId: "docker",
                    runtimeLabel: entry.containerName,
                    configLabelKind: "Image",
                },
                config,
            });
        },
        onRemoved: async (entry) => {
            const bridge = browser_bridges_js_1.BROWSER_BRIDGES.get(entry.sessionKey);
            if (bridge?.containerName === entry.containerName) {
                await (0, browser_bridge_js_1.stopBrowserBridgeServer)(bridge.bridge.server).catch(() => undefined);
                browser_bridges_js_1.BROWSER_BRIDGES.delete(entry.sessionKey);
            }
        },
    });
}
async function maybePruneSandboxes(cfg) {
    const now = Date.now();
    if (now - lastPruneAtMs < 5 * 60 * 1000) {
        return;
    }
    lastPruneAtMs = now;
    try {
        await pruneSandboxContainers(cfg);
        await pruneSandboxBrowsers(cfg);
    }
    catch (error) {
        const message = error instanceof Error
            ? error.message
            : typeof error === "string"
                ? error
                : JSON.stringify(error);
        runtime_js_1.defaultRuntime.error?.(`Sandbox prune failed: ${message ?? "unknown error"}`);
    }
}
