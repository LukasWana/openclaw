"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOpenClawDocsPath = resolveOpenClawDocsPath;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const openclaw_root_js_1 = require("../infra/openclaw-root.js");
async function resolveOpenClawDocsPath(params) {
    const workspaceDir = params.workspaceDir?.trim();
    if (workspaceDir) {
        const workspaceDocs = node_path_1.default.join(workspaceDir, "docs");
        if (node_fs_1.default.existsSync(workspaceDocs)) {
            return workspaceDocs;
        }
    }
    const packageRoot = await (0, openclaw_root_js_1.resolveOpenClawPackageRoot)({
        cwd: params.cwd,
        argv1: params.argv1,
        moduleUrl: params.moduleUrl,
    });
    if (!packageRoot) {
        return null;
    }
    const packageDocs = node_path_1.default.join(packageRoot, "docs");
    return node_fs_1.default.existsSync(packageDocs) ? packageDocs : null;
}
