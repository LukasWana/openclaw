"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.assertNoHardlinkedFinalPath = assertNoHardlinkedFinalPath;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const path_guards_js_1 = require("./path-guards.js");
async function assertNoHardlinkedFinalPath(params) {
    if (params.allowFinalHardlinkForUnlink) {
        return;
    }
    let stat;
    try {
        stat = await promises_1.default.stat(params.filePath);
    }
    catch (err) {
        if ((0, path_guards_js_1.isNotFoundPathError)(err)) {
            return;
        }
        throw err;
    }
    if (!stat.isFile()) {
        return;
    }
    if (stat.nlink > 1) {
        throw new Error(`Hardlinked path is not allowed under ${params.boundaryLabel} (${shortPath(params.root)}): ${shortPath(params.filePath)}`);
    }
}
function shortPath(value) {
    if (value.startsWith(node_os_1.default.homedir())) {
        return `~${value.slice(node_os_1.default.homedir().length)}`;
    }
    return value;
}
