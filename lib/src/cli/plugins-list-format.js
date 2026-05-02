"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatPluginLine = formatPluginLine;
const safe_text_js_1 = require("../terminal/safe-text.js");
const theme_js_1 = require("../terminal/theme.js");
const utils_js_1 = require("../utils.js");
function formatPluginLine(plugin, verbose = false) {
    const status = plugin.status === "loaded"
        ? theme_js_1.theme.success("loaded")
        : plugin.status === "disabled"
            ? theme_js_1.theme.warn("disabled")
            : theme_js_1.theme.error("error");
    const name = theme_js_1.theme.command(plugin.name || plugin.id);
    const idSuffix = plugin.name && plugin.name !== plugin.id ? theme_js_1.theme.muted(` (${plugin.id})`) : "";
    const desc = plugin.description
        ? theme_js_1.theme.muted(plugin.description.length > 60
            ? `${plugin.description.slice(0, 57)}...`
            : plugin.description)
        : theme_js_1.theme.muted("(no description)");
    const format = plugin.format ?? "openclaw";
    if (!verbose) {
        return `${name}${idSuffix} ${status} ${theme_js_1.theme.muted(`[${format}]`)} - ${desc}`;
    }
    const parts = [
        `${name}${idSuffix} ${status}`,
        `  format: ${format}`,
        `  source: ${theme_js_1.theme.muted((0, utils_js_1.shortenHomeInString)(plugin.source))}`,
        `  origin: ${plugin.origin}`,
    ];
    if (plugin.bundleFormat) {
        parts.push(`  bundle format: ${plugin.bundleFormat}`);
    }
    if (plugin.version) {
        parts.push(`  version: ${plugin.version}`);
    }
    if (plugin.activated !== undefined) {
        parts.push(`  activated: ${plugin.activated ? "yes" : "no"}`);
    }
    if (plugin.imported !== undefined) {
        parts.push(`  imported: ${plugin.imported ? "yes" : "no"}`);
    }
    if (plugin.explicitlyEnabled !== undefined) {
        parts.push(`  explicitly enabled: ${plugin.explicitlyEnabled ? "yes" : "no"}`);
    }
    if (plugin.activationSource) {
        parts.push(`  activation source: ${plugin.activationSource}`);
    }
    if (plugin.activationReason) {
        parts.push(`  activation reason: ${(0, safe_text_js_1.sanitizeTerminalText)(plugin.activationReason)}`);
    }
    if (plugin.providerIds.length > 0) {
        parts.push(`  providers: ${plugin.providerIds.join(", ")}`);
    }
    if (plugin.activated !== undefined || plugin.activationSource || plugin.activationReason) {
        const activationSummary = plugin.activated === false
            ? "inactive"
            : (plugin.activationSource ?? (plugin.activated ? "active" : "inactive"));
        parts.push(`  activation: ${activationSummary}`);
    }
    if (plugin.error) {
        parts.push(theme_js_1.theme.error(`  error: ${plugin.error}`));
    }
    return parts.join("\n");
}
