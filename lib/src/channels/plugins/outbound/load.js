"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadChannelOutboundAdapter = loadChannelOutboundAdapter;
const registry_loader_js_1 = require("../registry-loader.js");
// Channel docking: outbound sends should stay cheap to import.
//
// The full channel plugins (src/channels/plugins/*.ts) pull in status,
// setup, gateway monitors, etc. Outbound delivery only needs chunking +
// send primitives, so we keep a dedicated, lightweight loader here.
const loadOutboundAdapterFromRegistry = (0, registry_loader_js_1.createChannelRegistryLoader)((entry) => entry.plugin.outbound);
async function loadChannelOutboundAdapter(id) {
    return loadOutboundAdapterFromRegistry(id);
}
