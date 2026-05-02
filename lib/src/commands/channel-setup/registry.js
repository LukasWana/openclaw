"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveChannelSetupWizardAdapterForPlugin = resolveChannelSetupWizardAdapterForPlugin;
exports.getChannelSetupWizardAdapter = getChannelSetupWizardAdapter;
exports.listChannelSetupWizardAdapters = listChannelSetupWizardAdapters;
const setup_registry_js_1 = require("../../channels/plugins/setup-registry.js");
const setup_wizard_js_1 = require("../../channels/plugins/setup-wizard.js");
const setupWizardAdapters = new WeakMap();
function isChannelSetupWizardAdapter(setupWizard) {
    return Boolean(setupWizard &&
        typeof setupWizard === "object" &&
        "getStatus" in setupWizard &&
        typeof setupWizard.getStatus === "function" &&
        "configure" in setupWizard &&
        typeof setupWizard.configure === "function");
}
function isDeclarativeChannelSetupWizard(setupWizard) {
    return Boolean(setupWizard &&
        typeof setupWizard === "object" &&
        "status" in setupWizard &&
        "credentials" in setupWizard);
}
function resolveChannelSetupWizardAdapterForPlugin(plugin) {
    if (!plugin) {
        return undefined;
    }
    const { setupWizard } = plugin;
    if (isChannelSetupWizardAdapter(setupWizard)) {
        return setupWizard;
    }
    if (isDeclarativeChannelSetupWizard(setupWizard)) {
        const cached = setupWizardAdapters.get(plugin);
        if (cached) {
            return cached;
        }
        const adapter = (0, setup_wizard_js_1.buildChannelSetupWizardAdapterFromSetupWizard)({
            plugin,
            wizard: setupWizard,
        });
        setupWizardAdapters.set(plugin, adapter);
        return adapter;
    }
    return undefined;
}
const getChannelSetupWizardAdapterMap = () => {
    const adapters = new Map();
    for (const plugin of (0, setup_registry_js_1.listChannelSetupPlugins)()) {
        const adapter = resolveChannelSetupWizardAdapterForPlugin(plugin);
        if (!adapter) {
            continue;
        }
        adapters.set(plugin.id, adapter);
    }
    return adapters;
};
function getChannelSetupWizardAdapter(channel) {
    return getChannelSetupWizardAdapterMap().get(channel);
}
function listChannelSetupWizardAdapters() {
    return Array.from(getChannelSetupWizardAdapterMap().values());
}
