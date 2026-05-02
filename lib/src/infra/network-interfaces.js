"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readNetworkInterfaces = readNetworkInterfaces;
exports.safeNetworkInterfaces = safeNetworkInterfaces;
exports.listExternalInterfaceAddresses = listExternalInterfaceAddresses;
exports.pickMatchingExternalInterfaceAddress = pickMatchingExternalInterfaceAddress;
const node_os_1 = __importDefault(require("node:os"));
function normalizeNetworkInterfaceFamily(family) {
    if (family === "IPv4" || family === 4) {
        return "IPv4";
    }
    if (family === "IPv6" || family === 6) {
        return "IPv6";
    }
    return undefined;
}
function readNetworkInterfaces(networkInterfaces = node_os_1.default.networkInterfaces) {
    return networkInterfaces();
}
function safeNetworkInterfaces(networkInterfaces = node_os_1.default.networkInterfaces) {
    try {
        return readNetworkInterfaces(networkInterfaces);
    }
    catch {
        return undefined;
    }
}
function listExternalInterfaceAddresses(snapshot, family) {
    const addresses = [];
    if (!snapshot) {
        return addresses;
    }
    for (const [name, entries] of Object.entries(snapshot)) {
        if (!entries) {
            continue;
        }
        for (const entry of entries) {
            if (!entry || entry.internal) {
                continue;
            }
            const address = entry.address?.trim();
            if (!address) {
                continue;
            }
            const entryFamily = normalizeNetworkInterfaceFamily(entry.family);
            if (!entryFamily || (family && entryFamily !== family)) {
                continue;
            }
            addresses.push({ name, address, family: entryFamily });
        }
    }
    return addresses;
}
function pickMatchingExternalInterfaceAddress(snapshot, params) {
    const { family, preferredNames = [], matches = () => true } = params;
    const addresses = listExternalInterfaceAddresses(snapshot, family);
    for (const name of preferredNames) {
        const preferred = addresses.find((entry) => entry.name === name && matches(entry.address));
        if (preferred) {
            return preferred.address;
        }
    }
    return addresses.find((entry) => matches(entry.address))?.address;
}
