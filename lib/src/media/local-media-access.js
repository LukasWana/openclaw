"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LocalMediaAccessError = void 0;
exports.getDefaultLocalRoots = getDefaultLocalRoots;
exports.assertLocalMediaAllowed = assertLocalMediaAllowed;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const local_file_access_js_1 = require("../infra/local-file-access.js");
const local_roots_js_1 = require("./local-roots.js");
class LocalMediaAccessError extends Error {
    constructor(code, message, options) {
        super(message, options);
        this.code = code;
        this.name = "LocalMediaAccessError";
    }
}
exports.LocalMediaAccessError = LocalMediaAccessError;
function getDefaultLocalRoots() {
    return (0, local_roots_js_1.getDefaultMediaLocalRoots)();
}
async function assertLocalMediaAllowed(mediaPath, localRoots) {
    if (localRoots === "any") {
        return;
    }
    try {
        (0, local_file_access_js_1.assertNoWindowsNetworkPath)(mediaPath, "Local media path");
    }
    catch (err) {
        throw new LocalMediaAccessError("network-path-not-allowed", err.message, {
            cause: err,
        });
    }
    const roots = localRoots ?? getDefaultLocalRoots();
    let resolved;
    try {
        resolved = await promises_1.default.realpath(mediaPath);
    }
    catch {
        resolved = node_path_1.default.resolve(mediaPath);
    }
    if (localRoots === undefined) {
        const workspaceRoot = roots.find((root) => node_path_1.default.basename(root) === "workspace");
        if (workspaceRoot) {
            const stateDir = node_path_1.default.dirname(workspaceRoot);
            const rel = node_path_1.default.relative(stateDir, resolved);
            if (rel && !rel.startsWith("..") && !node_path_1.default.isAbsolute(rel)) {
                const firstSegment = rel.split(node_path_1.default.sep)[0] ?? "";
                if (firstSegment.startsWith("workspace-")) {
                    throw new LocalMediaAccessError("path-not-allowed", `Local media path is not under an allowed directory: ${mediaPath}`);
                }
            }
        }
    }
    for (const root of roots) {
        let resolvedRoot;
        try {
            resolvedRoot = await promises_1.default.realpath(root);
        }
        catch {
            resolvedRoot = node_path_1.default.resolve(root);
        }
        if (resolvedRoot === node_path_1.default.parse(resolvedRoot).root) {
            throw new LocalMediaAccessError("invalid-root", `Invalid localRoots entry (refuses filesystem root): ${root}. Pass a narrower directory.`);
        }
        if (resolved === resolvedRoot || resolved.startsWith(resolvedRoot + node_path_1.default.sep)) {
            return;
        }
    }
    throw new LocalMediaAccessError("path-not-allowed", `Local media path is not under an allowed directory: ${mediaPath}`);
}
