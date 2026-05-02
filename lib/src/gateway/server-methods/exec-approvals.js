"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.execApprovalsHandlers = void 0;
const exec_approvals_js_1 = require("../../infra/exec-approvals.js");
const index_js_1 = require("../protocol/index.js");
const base_hash_js_1 = require("./base-hash.js");
const nodes_helpers_js_1 = require("./nodes.helpers.js");
const validation_js_1 = require("./validation.js");
function requireApprovalsBaseHash(params, snapshot, respond) {
    if (!snapshot.exists) {
        return true;
    }
    if (!snapshot.hash) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "exec approvals base hash unavailable; re-run exec.approvals.get and retry"));
        return false;
    }
    const baseHash = (0, base_hash_js_1.resolveBaseHashParam)(params);
    if (!baseHash) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "exec approvals base hash required; re-run exec.approvals.get and retry"));
        return false;
    }
    if (baseHash !== snapshot.hash) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "exec approvals changed since last load; re-run exec.approvals.get and retry"));
        return false;
    }
    return true;
}
function redactExecApprovals(file) {
    const socketPath = file.socket?.path?.trim();
    return {
        ...file,
        socket: socketPath ? { path: socketPath } : undefined,
    };
}
function toExecApprovalsPayload(snapshot) {
    return {
        path: snapshot.path,
        exists: snapshot.exists,
        hash: snapshot.hash,
        file: redactExecApprovals(snapshot.file),
    };
}
function resolveNodeIdOrRespond(nodeId, respond) {
    const id = nodeId.trim();
    if (!id) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "nodeId required"));
        return null;
    }
    return id;
}
exports.execApprovalsHandlers = {
    "exec.approvals.get": ({ params, respond }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateExecApprovalsGetParams, "exec.approvals.get", respond)) {
            return;
        }
        (0, exec_approvals_js_1.ensureExecApprovals)();
        const snapshot = (0, exec_approvals_js_1.readExecApprovalsSnapshot)();
        respond(true, toExecApprovalsPayload(snapshot), undefined);
    },
    "exec.approvals.set": ({ params, respond }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateExecApprovalsSetParams, "exec.approvals.set", respond)) {
            return;
        }
        (0, exec_approvals_js_1.ensureExecApprovals)();
        const snapshot = (0, exec_approvals_js_1.readExecApprovalsSnapshot)();
        if (!requireApprovalsBaseHash(params, snapshot, respond)) {
            return;
        }
        const incoming = params.file;
        if (!incoming || typeof incoming !== "object") {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "exec approvals file is required"));
            return;
        }
        const normalized = (0, exec_approvals_js_1.normalizeExecApprovals)(incoming);
        const next = (0, exec_approvals_js_1.mergeExecApprovalsSocketDefaults)({ normalized, current: snapshot.file });
        (0, exec_approvals_js_1.saveExecApprovals)(next);
        const nextSnapshot = (0, exec_approvals_js_1.readExecApprovalsSnapshot)();
        respond(true, toExecApprovalsPayload(nextSnapshot), undefined);
    },
    "exec.approvals.node.get": async ({ params, respond, context }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateExecApprovalsNodeGetParams, "exec.approvals.node.get", respond)) {
            return;
        }
        const { nodeId } = params;
        const id = resolveNodeIdOrRespond(nodeId, respond);
        if (!id) {
            return;
        }
        await (0, nodes_helpers_js_1.respondUnavailableOnThrow)(respond, async () => {
            const res = await context.nodeRegistry.invoke({
                nodeId: id,
                command: "system.execApprovals.get",
                params: {},
            });
            if (!(0, nodes_helpers_js_1.respondUnavailableOnNodeInvokeError)(respond, res)) {
                return;
            }
            const payload = res.payloadJSON ? (0, nodes_helpers_js_1.safeParseJson)(res.payloadJSON) : res.payload;
            respond(true, payload, undefined);
        });
    },
    "exec.approvals.node.set": async ({ params, respond, context }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateExecApprovalsNodeSetParams, "exec.approvals.node.set", respond)) {
            return;
        }
        const { nodeId, file, baseHash } = params;
        const id = resolveNodeIdOrRespond(nodeId, respond);
        if (!id) {
            return;
        }
        await (0, nodes_helpers_js_1.respondUnavailableOnThrow)(respond, async () => {
            const res = await context.nodeRegistry.invoke({
                nodeId: id,
                command: "system.execApprovals.set",
                params: { file, baseHash },
            });
            if (!(0, nodes_helpers_js_1.respondUnavailableOnNodeInvokeError)(respond, res)) {
                return;
            }
            const payload = (0, nodes_helpers_js_1.safeParseJson)(res.payloadJSON ?? null);
            respond(true, payload, undefined);
        });
    },
};
