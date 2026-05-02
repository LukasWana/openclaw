"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleNodeInvokeResult = void 0;
const index_js_1 = require("../protocol/index.js");
const nodes_helpers_js_1 = require("./nodes.helpers.js");
function normalizeNodeInvokeResultParams(params) {
    if (!params || typeof params !== "object") {
        return params;
    }
    const raw = params;
    const normalized = { ...raw };
    if (normalized.payloadJSON === null) {
        delete normalized.payloadJSON;
    }
    else if (normalized.payloadJSON !== undefined && typeof normalized.payloadJSON !== "string") {
        if (normalized.payload === undefined) {
            normalized.payload = normalized.payloadJSON;
        }
        delete normalized.payloadJSON;
    }
    if (normalized.error === null) {
        delete normalized.error;
    }
    return normalized;
}
const handleNodeInvokeResult = async ({ params, respond, context, client, }) => {
    const normalizedParams = normalizeNodeInvokeResultParams(params);
    if (!(0, index_js_1.validateNodeInvokeResultParams)(normalizedParams)) {
        (0, nodes_helpers_js_1.respondInvalidParams)({
            respond,
            method: "node.invoke.result",
            validator: index_js_1.validateNodeInvokeResultParams,
        });
        return;
    }
    const p = normalizedParams;
    const callerNodeId = client?.connect?.device?.id ?? client?.connect?.client?.id;
    if (callerNodeId && callerNodeId !== p.nodeId) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "nodeId mismatch"));
        return;
    }
    const ok = context.nodeRegistry.handleInvokeResult({
        id: p.id,
        nodeId: p.nodeId,
        ok: p.ok,
        payload: p.payload,
        payloadJSON: p.payloadJSON ?? null,
        error: p.error ?? null,
    });
    if (!ok) {
        // Late-arriving results (after invoke timeout) are expected and harmless.
        // Return success instead of error to reduce log noise; client can discard.
        context.logGateway.debug(`late invoke result ignored: id=${p.id} node=${p.nodeId}`);
        respond(true, { ok: true, ignored: true }, undefined);
        return;
    }
    respond(true, { ok: true }, undefined);
};
exports.handleNodeInvokeResult = handleNodeInvokeResult;
