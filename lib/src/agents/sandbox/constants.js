"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SANDBOX_BROWSER_REGISTRY_PATH = exports.SANDBOX_REGISTRY_PATH = exports.SANDBOX_STATE_DIR = exports.SANDBOX_AGENT_WORKSPACE_MOUNT = exports.DEFAULT_SANDBOX_BROWSER_AUTOSTART_TIMEOUT_MS = exports.DEFAULT_SANDBOX_BROWSER_NOVNC_PORT = exports.DEFAULT_SANDBOX_BROWSER_VNC_PORT = exports.DEFAULT_SANDBOX_BROWSER_CDP_PORT = exports.DEFAULT_SANDBOX_BROWSER_NETWORK = exports.DEFAULT_SANDBOX_BROWSER_PREFIX = exports.SANDBOX_BROWSER_SECURITY_HASH_EPOCH = exports.DEFAULT_SANDBOX_COMMON_IMAGE = exports.DEFAULT_SANDBOX_BROWSER_IMAGE = exports.DEFAULT_TOOL_DENY = exports.DEFAULT_TOOL_ALLOW = exports.DEFAULT_SANDBOX_MAX_AGE_DAYS = exports.DEFAULT_SANDBOX_IDLE_HOURS = exports.DEFAULT_SANDBOX_WORKDIR = exports.DEFAULT_SANDBOX_CONTAINER_PREFIX = exports.DEFAULT_SANDBOX_IMAGE = exports.DEFAULT_SANDBOX_WORKSPACE_ROOT = void 0;
const node_path_1 = __importDefault(require("node:path"));
const ids_js_1 = require("../../channels/ids.js");
const paths_js_1 = require("../../config/paths.js");
exports.DEFAULT_SANDBOX_WORKSPACE_ROOT = node_path_1.default.join(paths_js_1.STATE_DIR, "sandboxes");
exports.DEFAULT_SANDBOX_IMAGE = "openclaw-sandbox:bookworm-slim";
exports.DEFAULT_SANDBOX_CONTAINER_PREFIX = "openclaw-sbx-";
exports.DEFAULT_SANDBOX_WORKDIR = "/workspace";
exports.DEFAULT_SANDBOX_IDLE_HOURS = 24;
exports.DEFAULT_SANDBOX_MAX_AGE_DAYS = 7;
exports.DEFAULT_TOOL_ALLOW = [
    "exec",
    "process",
    "read",
    "write",
    "edit",
    "apply_patch",
    "image",
    "sessions_list",
    "sessions_history",
    "sessions_send",
    "sessions_spawn",
    "sessions_yield",
    "subagents",
    "session_status",
];
// Provider docking: keep sandbox policy aligned with provider tool names.
exports.DEFAULT_TOOL_DENY = [
    "browser",
    "canvas",
    "nodes",
    "cron",
    "gateway",
    ...ids_js_1.CHANNEL_IDS,
];
exports.DEFAULT_SANDBOX_BROWSER_IMAGE = "openclaw-sandbox-browser:bookworm-slim";
exports.DEFAULT_SANDBOX_COMMON_IMAGE = "openclaw-sandbox-common:bookworm-slim";
exports.SANDBOX_BROWSER_SECURITY_HASH_EPOCH = "2026-04-05-cdp-source-range";
exports.DEFAULT_SANDBOX_BROWSER_PREFIX = "openclaw-sbx-browser-";
exports.DEFAULT_SANDBOX_BROWSER_NETWORK = "openclaw-sandbox-browser";
exports.DEFAULT_SANDBOX_BROWSER_CDP_PORT = 9222;
exports.DEFAULT_SANDBOX_BROWSER_VNC_PORT = 5900;
exports.DEFAULT_SANDBOX_BROWSER_NOVNC_PORT = 6080;
exports.DEFAULT_SANDBOX_BROWSER_AUTOSTART_TIMEOUT_MS = 12000;
exports.SANDBOX_AGENT_WORKSPACE_MOUNT = "/agent";
exports.SANDBOX_STATE_DIR = node_path_1.default.join(paths_js_1.STATE_DIR, "sandbox");
exports.SANDBOX_REGISTRY_PATH = node_path_1.default.join(exports.SANDBOX_STATE_DIR, "containers.json");
exports.SANDBOX_BROWSER_REGISTRY_PATH = node_path_1.default.join(exports.SANDBOX_STATE_DIR, "browsers.json");
