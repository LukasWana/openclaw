"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePluginUpdateSelection = resolvePluginUpdateSelection;
exports.resolveHookPackUpdateSelection = resolveHookPackUpdateSelection;
const npm_registry_spec_js_1 = require("../infra/npm-registry-spec.js");
const plugins_install_records_js_1 = require("./plugins-install-records.js");
function resolvePluginUpdateSelection(params) {
    if (params.all) {
        return { pluginIds: Object.keys(params.installs) };
    }
    if (!params.rawId) {
        return { pluginIds: [] };
    }
    const parsedSpec = (0, npm_registry_spec_js_1.parseRegistryNpmSpec)(params.rawId);
    if (!parsedSpec || parsedSpec.selectorKind === "none") {
        return { pluginIds: [params.rawId] };
    }
    const matches = Object.entries(params.installs).filter(([, install]) => {
        return (0, plugins_install_records_js_1.extractInstalledNpmPackageName)(install) === parsedSpec.name;
    });
    if (matches.length !== 1) {
        return { pluginIds: [params.rawId] };
    }
    const [pluginId] = matches[0];
    if (!pluginId) {
        return { pluginIds: [params.rawId] };
    }
    return {
        pluginIds: [pluginId],
        specOverrides: {
            [pluginId]: parsedSpec.raw,
        },
    };
}
function resolveHookPackUpdateSelection(params) {
    if (params.all) {
        return { hookIds: Object.keys(params.installs) };
    }
    if (!params.rawId) {
        return { hookIds: [] };
    }
    if (params.rawId in params.installs) {
        return { hookIds: [params.rawId] };
    }
    const parsedSpec = (0, npm_registry_spec_js_1.parseRegistryNpmSpec)(params.rawId);
    if (!parsedSpec || parsedSpec.selectorKind === "none") {
        return { hookIds: [] };
    }
    const matches = Object.entries(params.installs).filter(([, install]) => {
        return (0, plugins_install_records_js_1.extractInstalledNpmHookPackageName)(install) === parsedSpec.name;
    });
    if (matches.length !== 1) {
        return { hookIds: [] };
    }
    const [hookId] = matches[0];
    if (!hookId) {
        return { hookIds: [] };
    }
    return {
        hookIds: [hookId],
        specOverrides: {
            [hookId]: parsedSpec.raw,
        },
    };
}
