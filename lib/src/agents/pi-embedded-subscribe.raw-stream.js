"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.appendRawStream = appendRawStream;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
const env_js_1 = require("../infra/env.js");
let rawStreamReady = false;
function isRawStreamEnabled() {
    return (0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_RAW_STREAM);
}
function resolveRawStreamPath() {
    return (process.env.OPENCLAW_RAW_STREAM_PATH?.trim() ||
        node_path_1.default.join((0, paths_js_1.resolveStateDir)(), "logs", "raw-stream.jsonl"));
}
function appendRawStream(payload) {
    if (!isRawStreamEnabled()) {
        return;
    }
    const rawStreamPath = resolveRawStreamPath();
    if (!rawStreamReady) {
        rawStreamReady = true;
        try {
            node_fs_1.default.mkdirSync(node_path_1.default.dirname(rawStreamPath), { recursive: true });
        }
        catch {
            // ignore raw stream mkdir failures
        }
    }
    try {
        void node_fs_1.default.promises.appendFile(rawStreamPath, `${JSON.stringify(payload)}\n`);
    }
    catch {
        // ignore raw stream write failures
    }
}
