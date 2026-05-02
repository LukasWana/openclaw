"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveDebugProxyRootDir = resolveDebugProxyRootDir;
exports.resolveDebugProxyDbPath = resolveDebugProxyDbPath;
exports.resolveDebugProxyBlobDir = resolveDebugProxyBlobDir;
exports.resolveDebugProxyCertDir = resolveDebugProxyCertDir;
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
function resolveDebugProxyRootDir(env = process.env) {
    return node_path_1.default.join((0, paths_js_1.resolveStateDir)(env), "debug-proxy");
}
function resolveDebugProxyDbPath(env = process.env) {
    return node_path_1.default.join(resolveDebugProxyRootDir(env), "capture.sqlite");
}
function resolveDebugProxyBlobDir(env = process.env) {
    return node_path_1.default.join(resolveDebugProxyRootDir(env), "blobs");
}
function resolveDebugProxyCertDir(env = process.env) {
    return node_path_1.default.join(resolveDebugProxyRootDir(env), "certs");
}
