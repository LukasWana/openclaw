"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeManifestCommandAliases = normalizeManifestCommandAliases;
exports.resolveManifestCommandAliasOwnerInRegistry = resolveManifestCommandAliasOwnerInRegistry;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
function normalizeManifestCommandAliases(value) {
    if (!Array.isArray(value)) {
        return undefined;
    }
    const normalized = [];
    for (const entry of value) {
        if (typeof entry === "string") {
            const name = (0, string_coerce_js_1.normalizeOptionalString)(entry) ?? "";
            if (name) {
                normalized.push({ name });
            }
            continue;
        }
        if (!(0, utils_js_1.isRecord)(entry)) {
            continue;
        }
        const name = (0, string_coerce_js_1.normalizeOptionalString)(entry.name) ?? "";
        if (!name) {
            continue;
        }
        const kind = entry.kind === "runtime-slash" ? entry.kind : undefined;
        const cliCommand = (0, string_coerce_js_1.normalizeOptionalString)(entry.cliCommand) ?? "";
        normalized.push({
            name,
            ...(kind ? { kind } : {}),
            ...(cliCommand ? { cliCommand } : {}),
        });
    }
    return normalized.length > 0 ? normalized : undefined;
}
function resolveManifestCommandAliasOwnerInRegistry(params) {
    const normalizedCommand = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.command);
    if (!normalizedCommand) {
        return undefined;
    }
    const commandIsPluginId = params.registry.plugins.some((plugin) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(plugin.id) === normalizedCommand);
    if (commandIsPluginId) {
        return undefined;
    }
    for (const plugin of params.registry.plugins) {
        const alias = plugin.commandAliases?.find((entry) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry.name) === normalizedCommand);
        if (alias) {
            return { ...alias, pluginId: plugin.id };
        }
    }
    return undefined;
}
