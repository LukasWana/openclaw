"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOpenClawAgentDir = resolveOpenClawAgentDir;
exports.ensureOpenClawAgentEnv = ensureOpenClawAgentEnv;
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
const session_key_js_1 = require("../routing/session-key.js");
const utils_js_1 = require("../utils.js");
function resolveOpenClawAgentDir(env = process.env) {
    const override = env.OPENCLAW_AGENT_DIR?.trim() || env.PI_CODING_AGENT_DIR?.trim();
    if (override) {
        return (0, utils_js_1.resolveUserPath)(override, env);
    }
    const defaultAgentDir = node_path_1.default.join((0, paths_js_1.resolveStateDir)(env), "agents", session_key_js_1.DEFAULT_AGENT_ID, "agent");
    return (0, utils_js_1.resolveUserPath)(defaultAgentDir, env);
}
function ensureOpenClawAgentEnv() {
    const dir = resolveOpenClawAgentDir();
    if (!process.env.OPENCLAW_AGENT_DIR) {
        process.env.OPENCLAW_AGENT_DIR = dir;
    }
    if (!process.env.PI_CODING_AGENT_DIR) {
        process.env.PI_CODING_AGENT_DIR = dir;
    }
    return dir;
}
