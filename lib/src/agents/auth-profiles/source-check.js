"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasAnyAuthProfileStoreSource = hasAnyAuthProfileStoreSource;
const node_fs_1 = __importDefault(require("node:fs"));
const path_resolve_js_1 = require("./path-resolve.js");
const runtime_snapshots_js_1 = require("./runtime-snapshots.js");
function hasStoredAuthProfileFiles(agentDir) {
    return (node_fs_1.default.existsSync((0, path_resolve_js_1.resolveAuthStorePath)(agentDir)) ||
        node_fs_1.default.existsSync((0, path_resolve_js_1.resolveAuthStatePath)(agentDir)) ||
        node_fs_1.default.existsSync((0, path_resolve_js_1.resolveLegacyAuthStorePath)(agentDir)));
}
function hasAnyAuthProfileStoreSource(agentDir) {
    if ((0, runtime_snapshots_js_1.hasAnyRuntimeAuthProfileStoreSource)(agentDir)) {
        return true;
    }
    if (hasStoredAuthProfileFiles(agentDir)) {
        return true;
    }
    const authPath = (0, path_resolve_js_1.resolveAuthStorePath)(agentDir);
    const mainAuthPath = (0, path_resolve_js_1.resolveAuthStorePath)();
    if (agentDir && authPath !== mainAuthPath && hasStoredAuthProfileFiles(undefined)) {
        return true;
    }
    return false;
}
