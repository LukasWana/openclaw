"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveTaskFlowRegistryDir = resolveTaskFlowRegistryDir;
exports.resolveTaskFlowRegistrySqlitePath = resolveTaskFlowRegistrySqlitePath;
const node_path_1 = __importDefault(require("node:path"));
const task_registry_paths_js_1 = require("./task-registry.paths.js");
function resolveTaskFlowRegistryDir(env = process.env) {
    return node_path_1.default.join((0, task_registry_paths_js_1.resolveTaskStateDir)(env), "flows");
}
function resolveTaskFlowRegistrySqlitePath(env = process.env) {
    return node_path_1.default.join(resolveTaskFlowRegistryDir(env), "registry.sqlite");
}
