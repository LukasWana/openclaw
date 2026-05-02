"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadNodeHostConfig = loadNodeHostConfig;
exports.saveNodeHostConfig = saveNodeHostConfig;
exports.ensureNodeHostConfig = ensureNodeHostConfig;
const node_crypto_1 = __importDefault(require("node:crypto"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
const json_files_js_1 = require("../infra/json-files.js");
const NODE_HOST_FILE = "node.json";
function resolveNodeHostConfigPath() {
    return node_path_1.default.join((0, paths_js_1.resolveStateDir)(), NODE_HOST_FILE);
}
function normalizeConfig(config) {
    const base = {
        version: 1,
        nodeId: "",
        token: config?.token,
        displayName: config?.displayName,
        gateway: config?.gateway,
    };
    if (config?.version === 1 && typeof config.nodeId === "string") {
        base.nodeId = config.nodeId.trim();
    }
    if (!base.nodeId) {
        base.nodeId = node_crypto_1.default.randomUUID();
    }
    return base;
}
async function loadNodeHostConfig() {
    const filePath = resolveNodeHostConfigPath();
    try {
        const raw = await promises_1.default.readFile(filePath, "utf8");
        const parsed = JSON.parse(raw);
        return normalizeConfig(parsed);
    }
    catch {
        return null;
    }
}
async function saveNodeHostConfig(config) {
    const filePath = resolveNodeHostConfigPath();
    await (0, json_files_js_1.writeJsonAtomic)(filePath, config, { mode: 0o600 });
}
async function ensureNodeHostConfig() {
    const existing = await loadNodeHostConfig();
    const normalized = normalizeConfig(existing);
    await saveNodeHostConfig(normalized);
    return normalized;
}
