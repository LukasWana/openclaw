"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyNodesToolWorkspaceGuard = applyNodesToolWorkspaceGuard;
const pi_tools_read_js_1 = require("./pi-tools.read.js");
function applyNodesToolWorkspaceGuard(nodesToolBase, options) {
    if (options.fsPolicy?.workspaceOnly !== true) {
        return nodesToolBase;
    }
    return (0, pi_tools_read_js_1.wrapToolWorkspaceRootGuardWithOptions)(nodesToolBase, options.sandboxRoot ?? options.workspaceDir, {
        containerWorkdir: options.sandboxContainerWorkdir,
        normalizeGuardedPathParams: true,
        pathParamKeys: ["outPath"],
    });
}
