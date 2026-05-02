"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasApprovalTurnSourceRoute = hasApprovalTurnSourceRoute;
const config_js_1 = require("../config/config.js");
const exec_approval_surface_js_1 = require("./exec-approval-surface.js");
function hasApprovalTurnSourceRoute(params) {
    if (!params.turnSourceChannel?.trim()) {
        return false;
    }
    return ((0, exec_approval_surface_js_1.resolveExecApprovalInitiatingSurfaceState)({
        channel: params.turnSourceChannel,
        accountId: params.turnSourceAccountId,
        cfg: (0, config_js_1.loadConfig)(),
    }).kind === "enabled");
}
