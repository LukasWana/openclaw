"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listNodePairing = listNodePairing;
exports.getPairedNode = getPairedNode;
exports.requestNodePairing = requestNodePairing;
exports.approveNodePairing = approveNodePairing;
exports.rejectNodePairing = rejectNodePairing;
exports.verifyNodeToken = verifyNodeToken;
exports.updatePairedNodeMetadata = updatePairedNodeMetadata;
exports.renamePairedNode = renamePairedNode;
const node_crypto_1 = require("node:crypto");
const operator_scope_compat_js_1 = require("../shared/operator-scope-compat.js");
const string_normalization_js_1 = require("../shared/string-normalization.js");
const node_pairing_authz_js_1 = require("./node-pairing-authz.js");
const pairing_files_js_1 = require("./pairing-files.js");
const pairing_pending_js_1 = require("./pairing-pending.js");
const pairing_token_js_1 = require("./pairing-token.js");
const PENDING_TTL_MS = 5 * 60 * 1000;
const OPERATOR_ROLE = "operator";
const withLock = (0, pairing_files_js_1.createAsyncLock)();
function buildPendingNodePairingRequest(params) {
    return {
        requestId: params.requestId ?? (0, node_crypto_1.randomUUID)(),
        nodeId: params.req.nodeId,
        displayName: params.req.displayName,
        platform: params.req.platform,
        version: params.req.version,
        coreVersion: params.req.coreVersion,
        uiVersion: params.req.uiVersion,
        deviceFamily: params.req.deviceFamily,
        modelIdentifier: params.req.modelIdentifier,
        caps: (0, string_normalization_js_1.normalizeArrayBackedTrimmedStringList)(params.req.caps),
        commands: (0, string_normalization_js_1.normalizeArrayBackedTrimmedStringList)(params.req.commands),
        permissions: params.req.permissions,
        remoteIp: params.req.remoteIp,
        silent: params.req.silent,
        ts: Date.now(),
    };
}
function refreshPendingNodePairingRequest(existing, incoming) {
    return {
        ...existing,
        displayName: incoming.displayName ?? existing.displayName,
        platform: incoming.platform ?? existing.platform,
        version: incoming.version ?? existing.version,
        coreVersion: incoming.coreVersion ?? existing.coreVersion,
        uiVersion: incoming.uiVersion ?? existing.uiVersion,
        deviceFamily: incoming.deviceFamily ?? existing.deviceFamily,
        modelIdentifier: incoming.modelIdentifier ?? existing.modelIdentifier,
        caps: (0, string_normalization_js_1.normalizeArrayBackedTrimmedStringList)(incoming.caps) ?? existing.caps,
        commands: (0, string_normalization_js_1.normalizeArrayBackedTrimmedStringList)(incoming.commands) ?? existing.commands,
        permissions: incoming.permissions ?? existing.permissions,
        remoteIp: incoming.remoteIp ?? existing.remoteIp,
        // Preserve interactive visibility if either request needs attention.
        silent: Boolean(existing.silent && incoming.silent),
        ts: Date.now(),
    };
}
function resolveNodeApprovalRequiredScopes(pending) {
    const commands = Array.isArray(pending.commands) ? pending.commands : [];
    return (0, node_pairing_authz_js_1.resolveNodePairApprovalScopes)(commands);
}
function toPendingNodePairingEntry(pending) {
    return {
        ...pending,
        requiredApproveScopes: resolveNodeApprovalRequiredScopes(pending),
    };
}
async function loadState(baseDir) {
    const { pendingPath, pairedPath } = (0, pairing_files_js_1.resolvePairingPaths)(baseDir, "nodes");
    const [pending, paired] = await Promise.all([
        (0, pairing_files_js_1.readJsonFile)(pendingPath),
        (0, pairing_files_js_1.readJsonFile)(pairedPath),
    ]);
    const state = {
        pendingById: pending ?? {},
        pairedByNodeId: paired ?? {},
    };
    (0, pairing_files_js_1.pruneExpiredPending)(state.pendingById, Date.now(), PENDING_TTL_MS);
    return state;
}
async function persistState(state, baseDir) {
    const { pendingPath, pairedPath } = (0, pairing_files_js_1.resolvePairingPaths)(baseDir, "nodes");
    await Promise.all([
        (0, pairing_files_js_1.writeJsonAtomic)(pendingPath, state.pendingById),
        (0, pairing_files_js_1.writeJsonAtomic)(pairedPath, state.pairedByNodeId),
    ]);
}
function normalizeNodeId(nodeId) {
    return nodeId.trim();
}
function newToken() {
    return (0, pairing_token_js_1.generatePairingToken)();
}
async function listNodePairing(baseDir) {
    const state = await loadState(baseDir);
    const pending = Object.values(state.pendingById)
        .toSorted((a, b) => b.ts - a.ts)
        .map(toPendingNodePairingEntry);
    const paired = Object.values(state.pairedByNodeId).toSorted((a, b) => b.approvedAtMs - a.approvedAtMs);
    return { pending, paired };
}
async function getPairedNode(nodeId, baseDir) {
    const state = await loadState(baseDir);
    return state.pairedByNodeId[normalizeNodeId(nodeId)] ?? null;
}
async function requestNodePairing(req, baseDir) {
    return await withLock(async () => {
        const state = await loadState(baseDir);
        const nodeId = normalizeNodeId(req.nodeId);
        if (!nodeId) {
            throw new Error("nodeId required");
        }
        const pendingForNode = Object.values(state.pendingById)
            .filter((pending) => pending.nodeId === nodeId)
            .toSorted((left, right) => right.ts - left.ts);
        return await (0, pairing_files_js_1.reconcilePendingPairingRequests)({
            pendingById: state.pendingById,
            existing: pendingForNode,
            incoming: {
                ...req,
                nodeId,
            },
            canRefreshSingle: () => true,
            refreshSingle: (existing, incoming) => refreshPendingNodePairingRequest(existing, incoming),
            buildReplacement: ({ existing, incoming }) => buildPendingNodePairingRequest({
                req: {
                    ...incoming,
                    silent: Boolean(incoming.silent && existing.every((pending) => pending.silent === true)),
                },
            }),
            persist: async () => await persistState(state, baseDir),
        });
    });
}
async function approveNodePairing(requestId, options, baseDir) {
    return await withLock(async () => {
        const state = await loadState(baseDir);
        const pending = state.pendingById[requestId];
        if (!pending) {
            return null;
        }
        const requiredScopes = resolveNodeApprovalRequiredScopes(pending);
        const missingScope = (0, operator_scope_compat_js_1.resolveMissingRequestedScope)({
            role: OPERATOR_ROLE,
            requestedScopes: requiredScopes,
            allowedScopes: options.callerScopes ?? [],
        });
        if (missingScope) {
            return { status: "forbidden", missingScope };
        }
        const now = Date.now();
        const existing = state.pairedByNodeId[pending.nodeId];
        const node = {
            nodeId: pending.nodeId,
            token: newToken(),
            displayName: pending.displayName,
            platform: pending.platform,
            version: pending.version,
            coreVersion: pending.coreVersion,
            uiVersion: pending.uiVersion,
            deviceFamily: pending.deviceFamily,
            modelIdentifier: pending.modelIdentifier,
            caps: pending.caps,
            commands: pending.commands,
            permissions: pending.permissions,
            remoteIp: pending.remoteIp,
            createdAtMs: existing?.createdAtMs ?? now,
            approvedAtMs: now,
        };
        delete state.pendingById[requestId];
        state.pairedByNodeId[pending.nodeId] = node;
        await persistState(state, baseDir);
        return { requestId, node };
    });
}
async function rejectNodePairing(requestId, baseDir) {
    return await withLock(async () => {
        return await (0, pairing_pending_js_1.rejectPendingPairingRequest)({
            requestId,
            idKey: "nodeId",
            loadState: () => loadState(baseDir),
            persistState: (state) => persistState(state, baseDir),
            getId: (pending) => pending.nodeId,
        });
    });
}
async function verifyNodeToken(nodeId, token, baseDir) {
    const state = await loadState(baseDir);
    const normalized = normalizeNodeId(nodeId);
    const node = state.pairedByNodeId[normalized];
    if (!node) {
        return { ok: false };
    }
    return (0, pairing_token_js_1.verifyPairingToken)(token, node.token) ? { ok: true, node } : { ok: false };
}
async function updatePairedNodeMetadata(nodeId, patch, baseDir) {
    await withLock(async () => {
        const state = await loadState(baseDir);
        const normalized = normalizeNodeId(nodeId);
        const existing = state.pairedByNodeId[normalized];
        if (!existing) {
            return;
        }
        const next = {
            ...existing,
            displayName: patch.displayName ?? existing.displayName,
            platform: patch.platform ?? existing.platform,
            version: patch.version ?? existing.version,
            coreVersion: patch.coreVersion ?? existing.coreVersion,
            uiVersion: patch.uiVersion ?? existing.uiVersion,
            deviceFamily: patch.deviceFamily ?? existing.deviceFamily,
            modelIdentifier: patch.modelIdentifier ?? existing.modelIdentifier,
            remoteIp: patch.remoteIp ?? existing.remoteIp,
            caps: patch.caps ?? existing.caps,
            commands: patch.commands ?? existing.commands,
            bins: patch.bins ?? existing.bins,
            permissions: patch.permissions ?? existing.permissions,
            lastConnectedAtMs: patch.lastConnectedAtMs ?? existing.lastConnectedAtMs,
        };
        state.pairedByNodeId[normalized] = next;
        await persistState(state, baseDir);
    });
}
async function renamePairedNode(nodeId, displayName, baseDir) {
    return await withLock(async () => {
        const state = await loadState(baseDir);
        const normalized = normalizeNodeId(nodeId);
        const existing = state.pairedByNodeId[normalized];
        if (!existing) {
            return null;
        }
        const trimmed = displayName.trim();
        if (!trimmed) {
            throw new Error("displayName required");
        }
        const next = { ...existing, displayName: trimmed };
        state.pairedByNodeId[normalized] = next;
        await persistState(state, baseDir);
        return next;
    });
}
