"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.writeJsonAtomic = exports.readJsonFile = exports.createAsyncLock = void 0;
exports.resolvePairingPaths = resolvePairingPaths;
exports.pruneExpiredPending = pruneExpiredPending;
exports.reconcilePendingPairingRequests = reconcilePendingPairingRequests;
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
var json_files_js_1 = require("./json-files.js");
Object.defineProperty(exports, "createAsyncLock", { enumerable: true, get: function () { return json_files_js_1.createAsyncLock; } });
Object.defineProperty(exports, "readJsonFile", { enumerable: true, get: function () { return json_files_js_1.readJsonFile; } });
Object.defineProperty(exports, "writeJsonAtomic", { enumerable: true, get: function () { return json_files_js_1.writeJsonAtomic; } });
function resolvePairingPaths(baseDir, subdir) {
    const root = baseDir ?? (0, paths_js_1.resolveStateDir)();
    const dir = node_path_1.default.join(root, subdir);
    return {
        dir,
        pendingPath: node_path_1.default.join(dir, "pending.json"),
        pairedPath: node_path_1.default.join(dir, "paired.json"),
    };
}
function pruneExpiredPending(pendingById, nowMs, ttlMs) {
    for (const [id, req] of Object.entries(pendingById)) {
        if (nowMs - req.ts > ttlMs) {
            delete pendingById[id];
        }
    }
}
async function reconcilePendingPairingRequests(params) {
    if (params.existing.length === 1 &&
        params.canRefreshSingle(params.existing[0], params.incoming)) {
        const refreshed = params.refreshSingle(params.existing[0], params.incoming);
        params.pendingById[refreshed.requestId] = refreshed;
        await params.persist();
        return { status: "pending", request: refreshed, created: false };
    }
    for (const existing of params.existing) {
        delete params.pendingById[existing.requestId];
    }
    const request = params.buildReplacement({
        existing: params.existing,
        incoming: params.incoming,
    });
    params.pendingById[request.requestId] = request;
    await params.persist();
    return { status: "pending", request, created: true };
}
