"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SANDBOX_MOUNT_FORMAT_VERSION = void 0;
exports.appendWorkspaceMountArgs = appendWorkspaceMountArgs;
const constants_js_1 = require("./constants.js");
exports.SANDBOX_MOUNT_FORMAT_VERSION = 2;
function formatManagedWorkspaceBind(params) {
    return `${params.hostPath}:${params.containerPath}:${params.readOnly ? "ro,z" : "z"}`;
}
function appendWorkspaceMountArgs(params) {
    const { args, workspaceDir, agentWorkspaceDir, workdir, workspaceAccess } = params;
    args.push("-v", formatManagedWorkspaceBind({
        hostPath: workspaceDir,
        containerPath: workdir,
        readOnly: workspaceAccess !== "rw",
    }));
    if (workspaceAccess !== "none" && workspaceDir !== agentWorkspaceDir) {
        args.push("-v", formatManagedWorkspaceBind({
            hostPath: agentWorkspaceDir,
            containerPath: constants_js_1.SANDBOX_AGENT_WORKSPACE_MOUNT,
            readOnly: workspaceAccess === "ro",
        }));
    }
}
