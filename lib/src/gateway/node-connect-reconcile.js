"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reconcileNodePairingOnConnect = reconcileNodePairingOnConnect;
const node_command_policy_js_1 = require("./node-command-policy.js");
function resolveApprovedReconnectCommands(params) {
    return (0, node_command_policy_js_1.normalizeDeclaredNodeCommands)({
        declaredCommands: Array.isArray(params.pairedCommands) ? params.pairedCommands : [],
        allowlist: params.allowlist,
    });
}
function buildNodePairingRequestInput(params) {
    return {
        nodeId: params.nodeId,
        displayName: params.connectParams.client.displayName,
        platform: params.connectParams.client.platform,
        version: params.connectParams.client.version,
        deviceFamily: params.connectParams.client.deviceFamily,
        modelIdentifier: params.connectParams.client.modelIdentifier,
        caps: params.connectParams.caps,
        commands: params.commands,
        remoteIp: params.remoteIp,
    };
}
async function reconcileNodePairingOnConnect(params) {
    const nodeId = params.connectParams.device?.id ?? params.connectParams.client.id;
    const allowlist = (0, node_command_policy_js_1.resolveNodeCommandAllowlist)(params.cfg, {
        platform: params.connectParams.client.platform,
        deviceFamily: params.connectParams.client.deviceFamily,
    });
    const declared = (0, node_command_policy_js_1.normalizeDeclaredNodeCommands)({
        declaredCommands: Array.isArray(params.connectParams.commands)
            ? params.connectParams.commands
            : [],
        allowlist,
    });
    if (!params.pairedNode) {
        const pendingPairing = await params.requestPairing(buildNodePairingRequestInput({
            nodeId,
            connectParams: params.connectParams,
            commands: declared,
            remoteIp: params.reportedClientIp,
        }));
        return {
            nodeId,
            effectiveCommands: declared,
            pendingPairing,
        };
    }
    const approvedCommands = resolveApprovedReconnectCommands({
        pairedCommands: params.pairedNode.commands,
        allowlist,
    });
    const hasCommandUpgrade = declared.some((command) => !approvedCommands.includes(command));
    if (hasCommandUpgrade) {
        const pendingPairing = await params.requestPairing(buildNodePairingRequestInput({
            nodeId,
            connectParams: params.connectParams,
            commands: declared,
            remoteIp: params.reportedClientIp,
        }));
        return {
            nodeId,
            effectiveCommands: approvedCommands,
            pendingPairing,
        };
    }
    return {
        nodeId,
        effectiveCommands: declared,
    };
}
