"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAuthStorePath = resolveAuthStorePath;
exports.resolveLegacyAuthStorePath = resolveLegacyAuthStorePath;
exports.resolveAuthStatePath = resolveAuthStatePath;
exports.resolveAuthStorePathForDisplay = resolveAuthStorePathForDisplay;
exports.resolveAuthStatePathForDisplay = resolveAuthStatePathForDisplay;
exports.resolveOAuthRefreshLockPath = resolveOAuthRefreshLockPath;
const node_crypto_1 = require("node:crypto");
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../../config/paths.js");
const utils_js_1 = require("../../utils.js");
const agent_paths_js_1 = require("../agent-paths.js");
const path_constants_js_1 = require("./path-constants.js");
function resolveAuthStorePath(agentDir) {
    const resolved = (0, utils_js_1.resolveUserPath)(agentDir ?? (0, agent_paths_js_1.resolveOpenClawAgentDir)());
    return node_path_1.default.join(resolved, path_constants_js_1.AUTH_PROFILE_FILENAME);
}
function resolveLegacyAuthStorePath(agentDir) {
    const resolved = (0, utils_js_1.resolveUserPath)(agentDir ?? (0, agent_paths_js_1.resolveOpenClawAgentDir)());
    return node_path_1.default.join(resolved, path_constants_js_1.LEGACY_AUTH_FILENAME);
}
function resolveAuthStatePath(agentDir) {
    const resolved = (0, utils_js_1.resolveUserPath)(agentDir ?? (0, agent_paths_js_1.resolveOpenClawAgentDir)());
    return node_path_1.default.join(resolved, path_constants_js_1.AUTH_STATE_FILENAME);
}
function resolveAuthStorePathForDisplay(agentDir) {
    const pathname = resolveAuthStorePath(agentDir);
    return pathname.startsWith("~") ? pathname : (0, utils_js_1.resolveUserPath)(pathname);
}
function resolveAuthStatePathForDisplay(agentDir) {
    const pathname = resolveAuthStatePath(agentDir);
    return pathname.startsWith("~") ? pathname : (0, utils_js_1.resolveUserPath)(pathname);
}
/**
 * Resolve the path of the cross-agent, per-profile OAuth refresh coordination
 * lock. The filename hashes `provider\0profileId` so it is filesystem-safe
 * for arbitrary unicode/control-character inputs and always bounded in
 * length. The NUL separator makes it impossible to collide two distinct
 * `(provider, profileId)` pairs by string concatenation.
 *
 * This lock is the serialization point that prevents the `refresh_token_reused`
 * storm when N agents share one OAuth profile (see issue #26322): every agent
 * that attempts a refresh acquires this same file lock, so only one HTTP
 * refresh is in-flight at a time and peers can adopt the resulting fresh
 * credentials instead of racing against a single-use refresh token.
 *
 * The key intentionally includes `provider` so that two profiles that
 * happen to share a `profileId` across providers (operator-renamed profile,
 * test fixture, etc.) do not needlessly serialize against each other.
 */
function resolveOAuthRefreshLockPath(provider, profileId) {
    const hash = (0, node_crypto_1.createHash)("sha256");
    hash.update(provider, "utf8");
    hash.update("\u0000", "utf8"); // NUL separator: unambiguous boundary.
    hash.update(profileId, "utf8");
    const safeId = `sha256-${hash.digest("hex")}`;
    return node_path_1.default.join((0, paths_js_1.resolveStateDir)(), "locks", "oauth-refresh", safeId);
}
