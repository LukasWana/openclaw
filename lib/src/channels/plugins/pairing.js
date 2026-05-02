"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listPairingChannels = listPairingChannels;
exports.getPairingAdapter = getPairingAdapter;
exports.requirePairingAdapter = requirePairingAdapter;
exports.resolvePairingChannel = resolvePairingChannel;
exports.notifyPairingApproved = notifyPairingApproved;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const registry_js_1 = require("./registry.js");
function listPairingChannels() {
    // Channel docking: pairing support is declared via plugin.pairing.
    return (0, registry_js_1.listChannelPlugins)()
        .filter((plugin) => plugin.pairing)
        .map((plugin) => plugin.id);
}
function getPairingAdapter(channelId) {
    const plugin = (0, registry_js_1.getChannelPlugin)(channelId);
    return plugin?.pairing ?? null;
}
function requirePairingAdapter(channelId) {
    const adapter = getPairingAdapter(channelId);
    if (!adapter) {
        throw new Error(`Channel ${channelId} does not support pairing`);
    }
    return adapter;
}
function resolvePairingChannel(raw) {
    const value = typeof raw === "string"
        ? raw
        : typeof raw === "number" || typeof raw === "boolean"
            ? String(raw)
            : "";
    const normalizedValue = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value);
    const normalized = (0, registry_js_1.normalizeChannelId)(normalizedValue);
    const channels = listPairingChannels();
    if (!normalized || !channels.includes(normalized)) {
        throw new Error(`Invalid channel: ${normalizedValue || "(empty)"} (expected one of: ${channels.join(", ")})`);
    }
    return normalized;
}
async function notifyPairingApproved(params) {
    // Extensions may provide adapter directly to bypass ESM module isolation
    const adapter = params.pairingAdapter ?? requirePairingAdapter(params.channelId);
    if (!adapter.notifyApproval) {
        return;
    }
    await adapter.notifyApproval({
        cfg: params.cfg,
        id: params.id,
        runtime: params.runtime,
    });
}
