"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listSandboxContainers = listSandboxContainers;
exports.listSandboxBrowsers = listSandboxBrowsers;
exports.removeSandboxContainer = removeSandboxContainer;
exports.removeSandboxBrowserContainer = removeSandboxBrowserContainer;
const config_js_1 = require("../../config/config.js");
const browser_bridge_js_1 = require("../../plugin-sdk/browser-bridge.js");
const backend_js_1 = require("./backend.js");
const browser_bridges_js_1 = require("./browser-bridges.js");
const docker_backend_js_1 = require("./docker-backend.js");
const registry_js_1 = require("./registry.js");
const shared_js_1 = require("./shared.js");
function toBrowserDockerRuntimeEntry(entry) {
    return {
        ...entry,
        backendId: "docker",
        runtimeLabel: entry.containerName,
        configLabelKind: "BrowserImage",
    };
}
async function listSandboxContainers() {
    const config = (0, config_js_1.loadConfig)();
    const registry = await (0, registry_js_1.readRegistry)();
    const results = [];
    for (const entry of registry.entries) {
        const backendId = entry.backendId ?? "docker";
        const manager = (0, backend_js_1.getSandboxBackendManager)(backendId);
        if (!manager) {
            results.push({
                ...entry,
                running: false,
                imageMatch: true,
            });
            continue;
        }
        const agentId = (0, shared_js_1.resolveSandboxAgentId)(entry.sessionKey);
        const runtime = await manager.describeRuntime({
            entry,
            config,
            agentId,
        });
        results.push({
            ...entry,
            image: runtime.actualConfigLabel ?? entry.image,
            running: runtime.running,
            imageMatch: runtime.configLabelMatch,
        });
    }
    return results;
}
async function listSandboxBrowsers() {
    const config = (0, config_js_1.loadConfig)();
    const registry = await (0, registry_js_1.readBrowserRegistry)();
    const results = [];
    for (const entry of registry.entries) {
        const agentId = (0, shared_js_1.resolveSandboxAgentId)(entry.sessionKey);
        const runtime = await docker_backend_js_1.dockerSandboxBackendManager.describeRuntime({
            entry: toBrowserDockerRuntimeEntry(entry),
            config,
            agentId,
        });
        results.push({
            ...entry,
            image: runtime.actualConfigLabel ?? entry.image,
            running: runtime.running,
            imageMatch: runtime.configLabelMatch,
        });
    }
    return results;
}
async function removeSandboxContainer(containerName) {
    const config = (0, config_js_1.loadConfig)();
    const registry = await (0, registry_js_1.readRegistry)();
    const entry = registry.entries.find((item) => item.containerName === containerName);
    if (entry) {
        const manager = (0, backend_js_1.getSandboxBackendManager)(entry.backendId ?? "docker");
        await manager?.removeRuntime({
            entry,
            config,
            agentId: (0, shared_js_1.resolveSandboxAgentId)(entry.sessionKey),
        });
    }
    await (0, registry_js_1.removeRegistryEntry)(containerName);
}
async function removeSandboxBrowserContainer(containerName) {
    const config = (0, config_js_1.loadConfig)();
    const registry = await (0, registry_js_1.readBrowserRegistry)();
    const entry = registry.entries.find((item) => item.containerName === containerName);
    if (entry) {
        await docker_backend_js_1.dockerSandboxBackendManager.removeRuntime({
            entry: toBrowserDockerRuntimeEntry(entry),
            config,
        });
    }
    await (0, registry_js_1.removeBrowserRegistryEntry)(containerName);
    for (const [sessionKey, bridge] of browser_bridges_js_1.BROWSER_BRIDGES.entries()) {
        if (bridge.containerName === containerName) {
            await (0, browser_bridge_js_1.stopBrowserBridgeServer)(bridge.bridge.server).catch(() => undefined);
            browser_bridges_js_1.BROWSER_BRIDGES.delete(sessionKey);
        }
    }
}
