"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePluginSourceRoots = void 0;
exports.formatPluginSourceForTable = formatPluginSourceForTable;
const node_path_1 = __importDefault(require("node:path"));
const utils_js_1 = require("../utils.js");
var roots_js_1 = require("./roots.js");
Object.defineProperty(exports, "resolvePluginSourceRoots", { enumerable: true, get: function () { return roots_js_1.resolvePluginSourceRoots; } });
function tryRelative(root, filePath) {
    const rel = node_path_1.default.relative(root, filePath);
    if (!rel || rel === ".") {
        return null;
    }
    if (rel === "..") {
        return null;
    }
    if (rel.startsWith(`..${node_path_1.default.sep}`) || rel.startsWith("../") || rel.startsWith("..\\")) {
        return null;
    }
    if (node_path_1.default.isAbsolute(rel)) {
        return null;
    }
    // Normalize to forward slashes for display (path.relative uses backslashes on Windows)
    return rel.replaceAll("\\", "/");
}
function formatPluginSourceForTable(plugin, roots) {
    const raw = plugin.source;
    if (plugin.origin === "bundled" && roots.stock) {
        const rel = tryRelative(roots.stock, raw);
        if (rel) {
            return { value: `stock:${rel}`, rootKey: "stock" };
        }
    }
    if (plugin.origin === "workspace" && roots.workspace) {
        const rel = tryRelative(roots.workspace, raw);
        if (rel) {
            return { value: `workspace:${rel}`, rootKey: "workspace" };
        }
    }
    if (plugin.origin === "global" && roots.global) {
        const rel = tryRelative(roots.global, raw);
        if (rel) {
            return { value: `global:${rel}`, rootKey: "global" };
        }
    }
    // Keep this stable/pasteable; only ~-shorten.
    return { value: (0, utils_js_1.shortenHomeInString)(raw) };
}
