"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createGatewayBroadcaster = createGatewayBroadcaster;
const method_scopes_js_1 = require("./method-scopes.js");
const server_constants_js_1 = require("./server-constants.js");
const ws_log_js_1 = require("./ws-log.js");
const EVENT_SCOPE_GUARDS = {
    "exec.approval.requested": [method_scopes_js_1.APPROVALS_SCOPE],
    "exec.approval.resolved": [method_scopes_js_1.APPROVALS_SCOPE],
    "plugin.approval.requested": [method_scopes_js_1.APPROVALS_SCOPE],
    "plugin.approval.resolved": [method_scopes_js_1.APPROVALS_SCOPE],
    "device.pair.requested": [method_scopes_js_1.PAIRING_SCOPE],
    "device.pair.resolved": [method_scopes_js_1.PAIRING_SCOPE],
    "node.pair.requested": [method_scopes_js_1.PAIRING_SCOPE],
    "node.pair.resolved": [method_scopes_js_1.PAIRING_SCOPE],
    "sessions.changed": [method_scopes_js_1.READ_SCOPE],
    "session.message": [method_scopes_js_1.READ_SCOPE],
    "session.tool": [method_scopes_js_1.READ_SCOPE],
};
function hasEventScope(client, event) {
    const required = EVENT_SCOPE_GUARDS[event];
    if (!required) {
        return true;
    }
    const role = client.connect.role ?? "operator";
    if (role !== "operator") {
        return false;
    }
    const scopes = Array.isArray(client.connect.scopes) ? client.connect.scopes : [];
    if (scopes.includes(method_scopes_js_1.ADMIN_SCOPE)) {
        return true;
    }
    if (required.includes(method_scopes_js_1.READ_SCOPE)) {
        return scopes.includes(method_scopes_js_1.READ_SCOPE) || scopes.includes(method_scopes_js_1.WRITE_SCOPE);
    }
    return required.some((scope) => scopes.includes(scope));
}
function createGatewayBroadcaster(params) {
    let seq = 0;
    const broadcastInternal = (event, payload, opts, targetConnIds) => {
        if (params.clients.size === 0) {
            return;
        }
        const isTargeted = Boolean(targetConnIds);
        const eventSeq = isTargeted ? undefined : ++seq;
        const frame = JSON.stringify({
            type: "event",
            event,
            payload,
            seq: eventSeq,
            stateVersion: opts?.stateVersion,
        });
        if ((0, ws_log_js_1.shouldLogWs)()) {
            const logMeta = {
                event,
                seq: eventSeq ?? "targeted",
                clients: params.clients.size,
                targets: targetConnIds ? targetConnIds.size : undefined,
                dropIfSlow: opts?.dropIfSlow,
                presenceVersion: opts?.stateVersion?.presence,
                healthVersion: opts?.stateVersion?.health,
            };
            if (event === "agent") {
                Object.assign(logMeta, (0, ws_log_js_1.summarizeAgentEventForWsLog)(payload));
            }
            (0, ws_log_js_1.logWs)("out", "event", logMeta);
        }
        for (const c of params.clients) {
            if (targetConnIds && !targetConnIds.has(c.connId)) {
                continue;
            }
            if (!hasEventScope(c, event)) {
                continue;
            }
            const slow = c.socket.bufferedAmount > server_constants_js_1.MAX_BUFFERED_BYTES;
            if (slow && opts?.dropIfSlow) {
                continue;
            }
            if (slow) {
                try {
                    c.socket.close(1008, "slow consumer");
                }
                catch {
                    /* ignore */
                }
                continue;
            }
            try {
                c.socket.send(frame);
            }
            catch {
                /* ignore */
            }
        }
    };
    const broadcast = (event, payload, opts) => broadcastInternal(event, payload, opts);
    const broadcastToConnIds = (event, payload, connIds, opts) => {
        if (connIds.size === 0) {
            return;
        }
        broadcastInternal(event, payload, opts, connIds);
    };
    return { broadcast, broadcastToConnIds };
}
