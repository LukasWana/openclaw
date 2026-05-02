"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSandboxBridgeReadFile = createSandboxBridgeReadFile;
exports.resolveSandboxedBridgeMediaPath = resolveSandboxedBridgeMediaPath;
const node_path_1 = __importDefault(require("node:path"));
const sandbox_paths_js_1 = require("./sandbox-paths.js");
function createSandboxBridgeReadFile(params) {
    return async (filePath) => await params.sandbox.bridge.readFile({
        filePath,
        cwd: params.sandbox.root,
    });
}
async function resolveSandboxedBridgeMediaPath(params) {
    const normalizeFileUrl = (rawPath) => rawPath.startsWith("file://") ? rawPath.slice("file://".length) : rawPath;
    const filePath = normalizeFileUrl(params.mediaPath);
    const enforceWorkspaceBoundary = async (hostPath) => {
        if (!params.sandbox.workspaceOnly) {
            return;
        }
        await (0, sandbox_paths_js_1.assertSandboxPath)({
            filePath: hostPath,
            cwd: params.sandbox.root,
            root: params.sandbox.root,
        });
    };
    const resolveDirect = () => params.sandbox.bridge.resolvePath({
        filePath,
        cwd: params.sandbox.root,
    });
    try {
        const resolved = resolveDirect();
        if (resolved.hostPath) {
            await enforceWorkspaceBoundary(resolved.hostPath);
        }
        return { resolved: resolved.hostPath ?? resolved.containerPath };
    }
    catch (err) {
        const fallbackDir = params.inboundFallbackDir?.trim();
        if (!fallbackDir) {
            throw err;
        }
        const fallbackPath = node_path_1.default.join(fallbackDir, node_path_1.default.basename(filePath));
        try {
            const stat = await params.sandbox.bridge.stat({
                filePath: fallbackPath,
                cwd: params.sandbox.root,
            });
            if (!stat) {
                throw err;
            }
        }
        catch {
            throw err;
        }
        const resolvedFallback = params.sandbox.bridge.resolvePath({
            filePath: fallbackPath,
            cwd: params.sandbox.root,
        });
        if (resolvedFallback.hostPath) {
            await enforceWorkspaceBoundary(resolvedFallback.hostPath);
        }
        return {
            resolved: resolvedFallback.hostPath ?? resolvedFallback.containerPath,
            rewrittenFrom: filePath,
        };
    }
}
