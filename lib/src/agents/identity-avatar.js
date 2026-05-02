"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAgentAvatar = resolveAgentAvatar;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const avatar_policy_js_1 = require("../shared/avatar-policy.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const agent_scope_js_1 = require("./agent-scope.js");
const identity_file_js_1 = require("./identity-file.js");
const identity_js_1 = require("./identity.js");
function resolveAvatarSource(cfg, agentId, opts) {
    if (opts?.includeUiOverride) {
        const fromUiConfig = (0, string_coerce_js_1.normalizeOptionalString)(cfg.ui?.assistant?.avatar) ?? null;
        if (fromUiConfig) {
            return fromUiConfig;
        }
    }
    const fromConfig = (0, string_coerce_js_1.normalizeOptionalString)((0, identity_js_1.resolveAgentIdentity)(cfg, agentId)?.avatar) ?? null;
    if (fromConfig) {
        return fromConfig;
    }
    const workspace = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId);
    const fromIdentity = (0, string_coerce_js_1.normalizeOptionalString)((0, identity_file_js_1.loadAgentIdentityFromWorkspace)(workspace)?.avatar) ?? null;
    return fromIdentity;
}
function resolveExistingPath(value) {
    try {
        return node_fs_1.default.realpathSync(value);
    }
    catch {
        return node_path_1.default.resolve(value);
    }
}
function resolveLocalAvatarPath(params) {
    const workspaceRoot = resolveExistingPath(params.workspaceDir);
    const raw = params.raw;
    const resolved = raw.startsWith("~") || node_path_1.default.isAbsolute(raw)
        ? (0, utils_js_1.resolveUserPath)(raw)
        : node_path_1.default.resolve(workspaceRoot, raw);
    const realPath = resolveExistingPath(resolved);
    if (!(0, avatar_policy_js_1.isPathWithinRoot)(workspaceRoot, realPath)) {
        return { ok: false, reason: "outside_workspace" };
    }
    if (!(0, avatar_policy_js_1.isSupportedLocalAvatarExtension)(realPath)) {
        return { ok: false, reason: "unsupported_extension" };
    }
    try {
        const stat = node_fs_1.default.statSync(realPath);
        if (!stat.isFile()) {
            return { ok: false, reason: "missing" };
        }
        if (stat.size > avatar_policy_js_1.AVATAR_MAX_BYTES) {
            return { ok: false, reason: "too_large" };
        }
    }
    catch {
        return { ok: false, reason: "missing" };
    }
    return { ok: true, filePath: realPath };
}
function resolveAgentAvatar(cfg, agentId, opts) {
    const source = resolveAvatarSource(cfg, agentId, opts);
    if (!source) {
        return { kind: "none", reason: "missing" };
    }
    if ((0, avatar_policy_js_1.isAvatarHttpUrl)(source)) {
        return { kind: "remote", url: source };
    }
    if ((0, avatar_policy_js_1.isAvatarDataUrl)(source)) {
        return { kind: "data", url: source };
    }
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId);
    const resolved = resolveLocalAvatarPath({ raw: source, workspaceDir });
    if (!resolved.ok) {
        return { kind: "none", reason: resolved.reason };
    }
    return { kind: "local", filePath: resolved.filePath };
}
