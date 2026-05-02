"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveGatewayDevMode = resolveGatewayDevMode;
exports.resolveDaemonInstallRuntimeInputs = resolveDaemonInstallRuntimeInputs;
exports.emitDaemonInstallRuntimeWarning = emitDaemonInstallRuntimeWarning;
exports.resolveDaemonNodeBinDir = resolveDaemonNodeBinDir;
const node_path_1 = __importDefault(require("node:path"));
const runtime_paths_js_1 = require("../daemon/runtime-paths.js");
const daemon_install_runtime_warning_js_1 = require("./daemon-install-runtime-warning.js");
function resolveGatewayDevMode(argv = process.argv) {
    const entry = argv[1];
    const normalizedEntry = entry?.replaceAll("\\", "/");
    return normalizedEntry?.includes("/src/") && normalizedEntry.endsWith(".ts");
}
async function resolveDaemonInstallRuntimeInputs(params) {
    const devMode = params.devMode ?? resolveGatewayDevMode();
    const nodePath = params.nodePath ??
        (await (0, runtime_paths_js_1.resolvePreferredNodePath)({
            env: params.env,
            runtime: params.runtime,
        }));
    return { devMode, nodePath };
}
async function emitDaemonInstallRuntimeWarning(params) {
    await (0, daemon_install_runtime_warning_js_1.emitNodeRuntimeWarning)({
        env: params.env,
        runtime: params.runtime,
        nodeProgram: params.programArguments[0],
        warn: params.warn,
        title: params.title,
    });
}
function resolveDaemonNodeBinDir(nodePath) {
    const trimmed = nodePath?.trim();
    if (!trimmed || !node_path_1.default.isAbsolute(trimmed)) {
        return undefined;
    }
    return [node_path_1.default.dirname(trimmed)];
}
