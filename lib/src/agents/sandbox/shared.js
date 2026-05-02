"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.slugifySessionKey = slugifySessionKey;
exports.resolveSandboxWorkspaceDir = resolveSandboxWorkspaceDir;
exports.resolveSandboxScopeKey = resolveSandboxScopeKey;
exports.resolveSandboxAgentId = resolveSandboxAgentId;
const node_path_1 = __importDefault(require("node:path"));
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const agent_scope_js_1 = require("../agent-scope.js");
const hash_js_1 = require("./hash.js");
function slugifySessionKey(value) {
    const trimmed = value.trim() || "session";
    const hash = (0, hash_js_1.hashTextSha256)(trimmed).slice(0, 8);
    const safe = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed)
        .replace(/[^a-z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "");
    const base = safe.slice(0, 32) || "session";
    return `${base}-${hash}`;
}
function resolveSandboxWorkspaceDir(root, sessionKey) {
    const resolvedRoot = (0, utils_js_1.resolveUserPath)(root);
    const slug = slugifySessionKey(sessionKey);
    return node_path_1.default.join(resolvedRoot, slug);
}
function resolveSandboxScopeKey(scope, sessionKey) {
    const trimmed = sessionKey.trim() || "main";
    if (scope === "shared") {
        return "shared";
    }
    if (scope === "session") {
        return trimmed;
    }
    const agentId = (0, agent_scope_js_1.resolveAgentIdFromSessionKey)(trimmed);
    return `agent:${agentId}`;
}
function resolveSandboxAgentId(scopeKey) {
    const trimmed = scopeKey.trim();
    if (!trimmed || trimmed === "shared") {
        return undefined;
    }
    const parts = trimmed.split(":").filter(Boolean);
    if (parts[0] === "agent" && parts[1]) {
        return (0, session_key_js_1.normalizeAgentId)(parts[1]);
    }
    return (0, agent_scope_js_1.resolveAgentIdFromSessionKey)(trimmed);
}
