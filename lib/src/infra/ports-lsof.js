"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveLsofCommand = resolveLsofCommand;
exports.resolveLsofCommandSync = resolveLsofCommandSync;
const node_fs_1 = __importDefault(require("node:fs"));
const promises_1 = __importDefault(require("node:fs/promises"));
const LSOF_CANDIDATES = process.platform === "darwin"
    ? ["/usr/sbin/lsof", "/usr/bin/lsof"]
    : ["/usr/bin/lsof", "/usr/sbin/lsof"];
async function canExecute(path) {
    try {
        await promises_1.default.access(path, node_fs_1.default.constants.X_OK);
        return true;
    }
    catch {
        return false;
    }
}
async function resolveLsofCommand() {
    for (const candidate of LSOF_CANDIDATES) {
        if (await canExecute(candidate)) {
            return candidate;
        }
    }
    return "lsof";
}
function resolveLsofCommandSync() {
    for (const candidate of LSOF_CANDIDATES) {
        try {
            node_fs_1.default.accessSync(candidate, node_fs_1.default.constants.X_OK);
            return candidate;
        }
        catch {
            // keep trying
        }
    }
    return "lsof";
}
