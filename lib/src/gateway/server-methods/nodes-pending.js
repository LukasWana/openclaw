"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.nodePendingHandlers = void 0;
const node_pending_work_js_1 = require("../node-pending-work.js");
const index_js_1 = require("../protocol/index.js");
const nodes_helpers_js_1 = require("./nodes.helpers.js");
const nodes_js_1 = require("./nodes.js");
function resolveClientNodeId(client) {
    const nodeId = client?.connect?.device?.id ?? client?.connect?.client?.id ?? "";
    const trimmed = nodeId.trim();
    return trimmed.length > 0 ? trimmed : null;
}
exports.nodePendingHandlers = {
    "node.pending.drain": async ({ params, respond, client }) => {
        if (!(0, index_js_1.validateNodePendingDrainParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "node.pending.drain",
                validator: index_js_1.validateNodePendingDrainParams,
            });
            return;
        }
        const nodeId = resolveClientNodeId(client);
        if (!nodeId) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "node.pending.drain requires a connected device identity"));
            return;
        }
        const p = params;
        const drained = (0, node_pending_work_js_1.drainNodePendingWork)(nodeId, {
            maxItems: p.maxItems,
            includeDefaultStatus: true,
        });
        respond(true, { nodeId, ...drained }, undefined);
    },
    "node.pending.enqueue": async ({ params, respond, context }) => {
        if (!(0, index_js_1.validateNodePendingEnqueueParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "node.pending.enqueue",
                validator: index_js_1.validateNodePendingEnqueueParams,
            });
            return;
        }
        const p = params;
        await (0, nodes_helpers_js_1.respondUnavailableOnThrow)(respond, async () => {
            const queued = (0, node_pending_work_js_1.enqueueNodePendingWork)({
                nodeId: p.nodeId,
                type: p.type,
                priority: p.priority,
                expiresInMs: p.expiresInMs,
            });
            let wakeTriggered = false;
            if (p.wake !== false && !queued.deduped && !context.nodeRegistry.get(p.nodeId)) {
                const wakeReqId = queued.item.id;
                context.logGateway.info(`node pending wake start node=${p.nodeId} req=${wakeReqId} type=${queued.item.type}`);
                const wake = await (0, nodes_js_1.maybeWakeNodeWithApns)(p.nodeId, { wakeReason: "node.pending" });
                context.logGateway.info(`node pending wake stage=wake1 node=${p.nodeId} req=${wakeReqId} ` +
                    `available=${wake.available} throttled=${wake.throttled} ` +
                    `path=${wake.path} durationMs=${wake.durationMs} ` +
                    `apnsStatus=${wake.apnsStatus ?? -1} apnsReason=${wake.apnsReason ?? "-"}`);
                wakeTriggered = wake.available;
                if (wake.available) {
                    const reconnected = await (0, nodes_js_1.waitForNodeReconnect)({
                        nodeId: p.nodeId,
                        context,
                        timeoutMs: nodes_js_1.NODE_WAKE_RECONNECT_WAIT_MS,
                    });
                    context.logGateway.info(`node pending wake stage=wait1 node=${p.nodeId} req=${wakeReqId} ` +
                        `reconnected=${reconnected} timeoutMs=${nodes_js_1.NODE_WAKE_RECONNECT_WAIT_MS}`);
                }
                if (!context.nodeRegistry.get(p.nodeId) && wake.available) {
                    const retryWake = await (0, nodes_js_1.maybeWakeNodeWithApns)(p.nodeId, {
                        force: true,
                        wakeReason: "node.pending",
                    });
                    context.logGateway.info(`node pending wake stage=wake2 node=${p.nodeId} req=${wakeReqId} force=true ` +
                        `available=${retryWake.available} throttled=${retryWake.throttled} ` +
                        `path=${retryWake.path} durationMs=${retryWake.durationMs} ` +
                        `apnsStatus=${retryWake.apnsStatus ?? -1} apnsReason=${retryWake.apnsReason ?? "-"}`);
                    if (retryWake.available) {
                        const reconnected = await (0, nodes_js_1.waitForNodeReconnect)({
                            nodeId: p.nodeId,
                            context,
                            timeoutMs: nodes_js_1.NODE_WAKE_RECONNECT_RETRY_WAIT_MS,
                        });
                        context.logGateway.info(`node pending wake stage=wait2 node=${p.nodeId} req=${wakeReqId} ` +
                            `reconnected=${reconnected} timeoutMs=${nodes_js_1.NODE_WAKE_RECONNECT_RETRY_WAIT_MS}`);
                    }
                }
                if (!context.nodeRegistry.get(p.nodeId)) {
                    const nudge = await (0, nodes_js_1.maybeSendNodeWakeNudge)(p.nodeId);
                    context.logGateway.info(`node pending wake nudge node=${p.nodeId} req=${wakeReqId} sent=${nudge.sent} ` +
                        `throttled=${nudge.throttled} reason=${nudge.reason} durationMs=${nudge.durationMs} ` +
                        `apnsStatus=${nudge.apnsStatus ?? -1} apnsReason=${nudge.apnsReason ?? "-"}`);
                    context.logGateway.warn(`node pending wake done node=${p.nodeId} req=${wakeReqId} connected=false reason=not_connected`);
                }
                else {
                    context.logGateway.info(`node pending wake done node=${p.nodeId} req=${wakeReqId} connected=true`);
                }
            }
            respond(true, {
                nodeId: p.nodeId,
                revision: queued.revision,
                queued: queued.item,
                wakeTriggered,
            }, undefined);
        });
    },
};
