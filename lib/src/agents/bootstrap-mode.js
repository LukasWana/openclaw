"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveBootstrapMode = resolveBootstrapMode;
function resolveBootstrapMode(params) {
    if (!params.bootstrapPending) {
        return "none";
    }
    if (params.runKind === "heartbeat" || params.runKind === "cron") {
        return "none";
    }
    if (!params.isPrimaryRun || !params.isInteractiveUserFacing) {
        return "none";
    }
    if (!params.hasBootstrapFileAccess) {
        return "none";
    }
    return params.isCanonicalWorkspace ? "full" : "limited";
}
