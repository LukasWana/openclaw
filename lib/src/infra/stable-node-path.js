"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveStableNodePath = resolveStableNodePath;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
/**
 * Homebrew Cellar paths (e.g. /opt/homebrew/Cellar/node/25.7.0/bin/node)
 * break when Homebrew upgrades Node and removes the old version directory.
 * Resolve these to a stable Homebrew-managed path that survives upgrades:
 *   - Default formula "node":  <prefix>/opt/node/bin/node  or  <prefix>/bin/node
 *   - Versioned formula "node@22":  <prefix>/opt/node@22/bin/node  (keg-only)
 */
async function resolveStableNodePath(nodePath) {
    const cellarMatch = nodePath.match(/^(.+?)[\\/]Cellar[\\/]([^\\/]+)[\\/][^\\/]+[\\/]bin[\\/]node$/);
    if (!cellarMatch) {
        return nodePath;
    }
    const prefix = cellarMatch[1]; // e.g. /opt/homebrew
    const formula = cellarMatch[2]; // e.g. "node" or "node@22"
    const pathModule = nodePath.includes("\\") ? node_path_1.default.win32 : node_path_1.default.posix;
    // Try the Homebrew opt symlink first — works for both default and versioned formulas.
    const optPath = pathModule.join(prefix, "opt", formula, "bin", "node");
    try {
        await promises_1.default.access(optPath);
        return optPath;
    }
    catch {
        // fall through
    }
    // For the default "node" formula, also try the direct bin symlink.
    if (formula === "node") {
        const binPath = pathModule.join(prefix, "bin", "node");
        try {
            await promises_1.default.access(binPath);
            return binPath;
        }
        catch {
            // fall through
        }
    }
    return nodePath;
}
