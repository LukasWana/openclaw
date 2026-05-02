"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureSandboxWorkspace = ensureSandboxWorkspace;
const node_fs_1 = __importDefault(require("node:fs"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const boundary_file_read_js_1 = require("../../infra/boundary-file-read.js");
const utils_js_1 = require("../../utils.js");
const workspace_js_1 = require("../workspace.js");
async function ensureSandboxWorkspace(workspaceDir, seedFrom, skipBootstrap) {
    await promises_1.default.mkdir(workspaceDir, { recursive: true });
    if (seedFrom) {
        const seed = (0, utils_js_1.resolveUserPath)(seedFrom);
        const files = [
            workspace_js_1.DEFAULT_AGENTS_FILENAME,
            workspace_js_1.DEFAULT_SOUL_FILENAME,
            workspace_js_1.DEFAULT_TOOLS_FILENAME,
            workspace_js_1.DEFAULT_IDENTITY_FILENAME,
            workspace_js_1.DEFAULT_USER_FILENAME,
            workspace_js_1.DEFAULT_BOOTSTRAP_FILENAME,
            workspace_js_1.DEFAULT_HEARTBEAT_FILENAME,
        ];
        for (const name of files) {
            const src = node_path_1.default.join(seed, name);
            const dest = node_path_1.default.join(workspaceDir, name);
            try {
                await promises_1.default.access(dest);
            }
            catch {
                try {
                    const opened = await (0, boundary_file_read_js_1.openBoundaryFile)({
                        absolutePath: src,
                        rootPath: seed,
                        boundaryLabel: "sandbox seed workspace",
                    });
                    if (!opened.ok) {
                        continue;
                    }
                    try {
                        const content = node_fs_1.default.readFileSync(opened.fd, "utf-8");
                        await promises_1.default.writeFile(dest, content, { encoding: "utf-8", flag: "wx" });
                    }
                    finally {
                        node_fs_1.default.closeSync(opened.fd);
                    }
                }
                catch {
                    // ignore missing seed file
                }
            }
        }
    }
    await (0, workspace_js_1.ensureAgentWorkspace)({
        dir: workspaceDir,
        ensureBootstrapFiles: !skipBootstrap,
    });
}
