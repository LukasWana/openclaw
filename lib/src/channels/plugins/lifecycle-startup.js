"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runChannelPluginStartupMaintenance = runChannelPluginStartupMaintenance;
const registry_js_1 = require("./registry.js");
async function runChannelPluginStartupMaintenance(params) {
    for (const plugin of (0, registry_js_1.listChannelPlugins)()) {
        const runStartupMaintenance = plugin.lifecycle?.runStartupMaintenance;
        if (!runStartupMaintenance) {
            continue;
        }
        try {
            await runStartupMaintenance(params);
        }
        catch (err) {
            params.log.warn?.(`${params.logPrefix?.trim() || "gateway"}: ${plugin.id} startup maintenance failed; continuing: ${String(err)}`);
        }
    }
}
