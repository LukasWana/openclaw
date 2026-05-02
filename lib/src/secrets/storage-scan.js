"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseEnvAssignmentValue = parseEnvAssignmentValue;
exports.listAuthProfileStorePaths = listAuthProfileStorePaths;
exports.listLegacyAuthJsonPaths = listLegacyAuthJsonPaths;
exports.listAgentModelsJsonPaths = listAgentModelsJsonPaths;
exports.readJsonObjectIfExists = readJsonObjectIfExists;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../agents/agent-scope.js");
const errors_js_1 = require("../infra/errors.js");
const utils_js_1 = require("../utils.js");
const auth_store_paths_js_1 = require("./auth-store-paths.js");
const shared_js_1 = require("./shared.js");
function isJsonObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function parseEnvAssignmentValue(raw) {
    return (0, shared_js_1.parseEnvValue)(raw);
}
function listAuthProfileStorePaths(config, stateDir) {
    return (0, auth_store_paths_js_1.listAuthProfileStorePaths)(config, stateDir);
}
function listLegacyAuthJsonPaths(stateDir) {
    const out = [];
    const agentsRoot = node_path_1.default.join((0, utils_js_1.resolveUserPath)(stateDir), "agents");
    if (!node_fs_1.default.existsSync(agentsRoot)) {
        return out;
    }
    for (const entry of node_fs_1.default.readdirSync(agentsRoot, { withFileTypes: true })) {
        if (!entry.isDirectory()) {
            continue;
        }
        const candidate = node_path_1.default.join(agentsRoot, entry.name, "agent", "auth.json");
        if (node_fs_1.default.existsSync(candidate)) {
            out.push(candidate);
        }
    }
    return out;
}
function resolveActiveAgentDir(stateDir, env = process.env) {
    const override = env.OPENCLAW_AGENT_DIR?.trim() || env.PI_CODING_AGENT_DIR?.trim();
    if (override) {
        return (0, utils_js_1.resolveUserPath)(override);
    }
    return node_path_1.default.join((0, utils_js_1.resolveUserPath)(stateDir), "agents", "main", "agent");
}
function listAgentModelsJsonPaths(config, stateDir, env = process.env) {
    const resolvedStateDir = (0, utils_js_1.resolveUserPath)(stateDir);
    const paths = new Set();
    paths.add(node_path_1.default.join(resolvedStateDir, "agents", "main", "agent", "models.json"));
    paths.add(node_path_1.default.join(resolveActiveAgentDir(stateDir, env), "models.json"));
    const agentsRoot = node_path_1.default.join(resolvedStateDir, "agents");
    if (node_fs_1.default.existsSync(agentsRoot)) {
        for (const entry of node_fs_1.default.readdirSync(agentsRoot, { withFileTypes: true })) {
            if (!entry.isDirectory()) {
                continue;
            }
            paths.add(node_path_1.default.join(agentsRoot, entry.name, "agent", "models.json"));
        }
    }
    for (const agentId of (0, agent_scope_js_1.listAgentIds)(config)) {
        if (agentId === "main") {
            paths.add(node_path_1.default.join(resolvedStateDir, "agents", "main", "agent", "models.json"));
            continue;
        }
        const agentDir = (0, agent_scope_js_1.resolveAgentDir)(config, agentId);
        paths.add(node_path_1.default.join((0, utils_js_1.resolveUserPath)(agentDir), "models.json"));
    }
    return [...paths];
}
function readJsonObjectIfExists(filePath, options = {}) {
    if (!node_fs_1.default.existsSync(filePath)) {
        return { value: null };
    }
    try {
        const stats = node_fs_1.default.statSync(filePath);
        if (options.requireRegularFile && !stats.isFile()) {
            return {
                value: null,
                error: `Refusing to read non-regular file: ${filePath}`,
            };
        }
        if (typeof options.maxBytes === "number" &&
            Number.isFinite(options.maxBytes) &&
            options.maxBytes >= 0 &&
            stats.size > options.maxBytes) {
            return {
                value: null,
                error: `Refusing to read oversized JSON (${stats.size} bytes): ${filePath}`,
            };
        }
        const raw = node_fs_1.default.readFileSync(filePath, "utf8");
        const parsed = JSON.parse(raw);
        if (!isJsonObject(parsed)) {
            return { value: null };
        }
        return { value: parsed };
    }
    catch (err) {
        return {
            value: null,
            error: (0, errors_js_1.formatErrorMessage)(err),
        };
    }
}
