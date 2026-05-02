"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createKnownNodeCatalog = createKnownNodeCatalog;
exports.listKnownNodes = listKnownNodes;
exports.getKnownNodeEntry = getKnownNodeEntry;
exports.getKnownNode = getKnownNode;
const device_pairing_js_1 = require("../infra/device-pairing.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function uniqueSortedStrings(...items) {
    const values = new Set();
    for (const item of items) {
        if (!item) {
            continue;
        }
        for (const value of item) {
            const trimmed = value.trim();
            if (trimmed) {
                values.add(trimmed);
            }
        }
    }
    return [...values].toSorted((left, right) => left.localeCompare(right));
}
function buildDevicePairingSource(entry) {
    return {
        nodeId: entry.deviceId,
        displayName: entry.displayName,
        platform: entry.platform,
        clientId: entry.clientId,
        clientMode: entry.clientMode,
        remoteIp: entry.remoteIp,
        approvedAtMs: entry.approvedAtMs,
    };
}
function buildApprovedNodeSource(entry) {
    return {
        nodeId: entry.nodeId,
        displayName: entry.displayName,
        platform: entry.platform,
        version: entry.version,
        coreVersion: entry.coreVersion,
        uiVersion: entry.uiVersion,
        remoteIp: entry.remoteIp,
        deviceFamily: entry.deviceFamily,
        modelIdentifier: entry.modelIdentifier,
        caps: entry.caps ?? [],
        commands: entry.commands ?? [],
        permissions: entry.permissions,
        approvedAtMs: entry.approvedAtMs,
    };
}
function buildEffectiveKnownNode(entry) {
    const { nodeId, devicePairing, nodePairing, live } = entry;
    return {
        nodeId,
        displayName: live?.displayName ?? nodePairing?.displayName ?? devicePairing?.displayName,
        platform: live?.platform ?? nodePairing?.platform ?? devicePairing?.platform,
        version: live?.version ?? nodePairing?.version,
        coreVersion: live?.coreVersion ?? nodePairing?.coreVersion,
        uiVersion: live?.uiVersion ?? nodePairing?.uiVersion,
        clientId: live?.clientId ?? devicePairing?.clientId,
        clientMode: live?.clientMode ?? devicePairing?.clientMode,
        deviceFamily: live?.deviceFamily ?? nodePairing?.deviceFamily,
        modelIdentifier: live?.modelIdentifier ?? nodePairing?.modelIdentifier,
        remoteIp: live?.remoteIp ?? nodePairing?.remoteIp ?? devicePairing?.remoteIp,
        caps: live ? uniqueSortedStrings(live.caps) : uniqueSortedStrings(nodePairing?.caps),
        commands: live
            ? uniqueSortedStrings(live.commands)
            : uniqueSortedStrings(nodePairing?.commands),
        pathEnv: live?.pathEnv,
        permissions: live?.permissions ?? nodePairing?.permissions,
        connectedAtMs: live?.connectedAtMs,
        approvedAtMs: nodePairing?.approvedAtMs ?? devicePairing?.approvedAtMs,
        paired: Boolean(devicePairing ?? nodePairing),
        connected: Boolean(live),
    };
}
function compareKnownNodes(left, right) {
    if (left.connected !== right.connected) {
        return left.connected ? -1 : 1;
    }
    const leftName = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(left.displayName ?? left.nodeId);
    const rightName = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(right.displayName ?? right.nodeId);
    if (leftName < rightName) {
        return -1;
    }
    if (leftName > rightName) {
        return 1;
    }
    return left.nodeId.localeCompare(right.nodeId);
}
function createKnownNodeCatalog(params) {
    const devicePairingById = new Map(params.pairedDevices
        .filter((entry) => (0, device_pairing_js_1.hasEffectivePairedDeviceRole)(entry, "node"))
        .map((entry) => [entry.deviceId, buildDevicePairingSource(entry)]));
    const nodePairingById = new Map((params.pairedNodes ?? []).map((entry) => [entry.nodeId, buildApprovedNodeSource(entry)]));
    const liveById = new Map(params.connectedNodes.map((entry) => [entry.nodeId, entry]));
    const nodeIds = new Set([
        ...devicePairingById.keys(),
        ...nodePairingById.keys(),
        ...liveById.keys(),
    ]);
    const entriesById = new Map();
    for (const nodeId of nodeIds) {
        const devicePairing = devicePairingById.get(nodeId);
        const nodePairing = nodePairingById.get(nodeId);
        const live = liveById.get(nodeId);
        entriesById.set(nodeId, {
            nodeId,
            devicePairing,
            nodePairing,
            live,
            effective: buildEffectiveKnownNode({
                nodeId,
                devicePairing,
                nodePairing,
                live,
            }),
        });
    }
    return { entriesById };
}
function listKnownNodes(catalog) {
    return [...catalog.entriesById.values()]
        .map((entry) => entry.effective)
        .toSorted(compareKnownNodes);
}
function getKnownNodeEntry(catalog, nodeId) {
    return catalog.entriesById.get(nodeId) ?? null;
}
function getKnownNode(catalog, nodeId) {
    return getKnownNodeEntry(catalog, nodeId)?.effective ?? null;
}
