"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSafeBaseDir = resolveSafeBaseDir;
exports.isWithinDir = isWithinDir;
const node_path_1 = __importDefault(require("node:path"));
const path_guards_js_1 = require("./path-guards.js");
function resolveSafeBaseDir(rootDir) {
    const resolved = node_path_1.default.resolve(rootDir);
    return resolved.endsWith(node_path_1.default.sep) ? resolved : `${resolved}${node_path_1.default.sep}`;
}
function isWithinDir(rootDir, targetPath) {
    return (0, path_guards_js_1.isPathInside)(rootDir, targetPath);
}
