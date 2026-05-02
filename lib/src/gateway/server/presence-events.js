"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.broadcastPresenceSnapshot = broadcastPresenceSnapshot;
const system_presence_js_1 = require("../../infra/system-presence.js");
function broadcastPresenceSnapshot(params) {
    const presenceVersion = params.incrementPresenceVersion();
    params.broadcast("presence", { presence: (0, system_presence_js_1.listSystemPresence)() }, {
        dropIfSlow: true,
        stateVersion: {
            presence: presenceVersion,
            health: params.getHealthVersion(),
        },
    });
    return presenceVersion;
}
