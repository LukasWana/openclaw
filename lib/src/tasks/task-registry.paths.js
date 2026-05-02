"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveTaskStateDir = resolveTaskStateDir;
exports.resolveTaskRegistryDir = resolveTaskRegistryDir;
exports.resolveTaskRegistrySqlitePath = resolveTaskRegistrySqlitePath;
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const node_worker_threads_1 = require("node:worker_threads");
const paths_js_1 = require("../config/paths.js");
function resolveTaskStateDir(env = process.env) {
    const explicit = env.OPENCLAW_STATE_DIR?.trim();
    if (explicit) {
        return (0, paths_js_1.resolveStateDir)(env);
    }
    if (env.VITEST || env.NODE_ENV === "test") {
        const workerIdRaw = env.VITEST_WORKER_ID ?? env.VITEST_POOL_ID ?? "";
        const workerId = Number.parseInt(workerIdRaw, 10);
        const shardSuffix = Number.isFinite(workerId)
            ? `${process.pid}-${workerId}`
            : node_worker_threads_1.isMainThread
                ? String(process.pid)
                : `${process.pid}-${node_worker_threads_1.threadId}`;
        return node_path_1.default.join(node_os_1.default.tmpdir(), "openclaw-test-state", shardSuffix);
    }
    return (0, paths_js_1.resolveStateDir)(env);
}
function resolveTaskRegistryDir(env = process.env) {
    return node_path_1.default.join(resolveTaskStateDir(env), "tasks");
}
function resolveTaskRegistrySqlitePath(env = process.env) {
    return node_path_1.default.join(resolveTaskRegistryDir(env), "runs.sqlite");
}
