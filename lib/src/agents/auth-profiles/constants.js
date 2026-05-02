"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.log = exports.EXTERNAL_CLI_NEAR_EXPIRY_MS = exports.EXTERNAL_CLI_SYNC_TTL_MS = exports.OAUTH_REFRESH_CALL_TIMEOUT_MS = exports.OAUTH_REFRESH_LOCK_OPTIONS = exports.AUTH_STORE_LOCK_OPTIONS = exports.MINIMAX_CLI_PROFILE_ID = exports.OPENAI_CODEX_DEFAULT_PROFILE_ID = exports.CODEX_CLI_PROFILE_ID = exports.CLAUDE_CLI_PROFILE_ID = exports.AUTH_STORE_VERSION = exports.LEGACY_AUTH_FILENAME = exports.AUTH_STATE_FILENAME = exports.AUTH_PROFILE_FILENAME = void 0;
const subsystem_js_1 = require("../../logging/subsystem.js");
var path_constants_js_1 = require("./path-constants.js");
Object.defineProperty(exports, "AUTH_PROFILE_FILENAME", { enumerable: true, get: function () { return path_constants_js_1.AUTH_PROFILE_FILENAME; } });
Object.defineProperty(exports, "AUTH_STATE_FILENAME", { enumerable: true, get: function () { return path_constants_js_1.AUTH_STATE_FILENAME; } });
Object.defineProperty(exports, "LEGACY_AUTH_FILENAME", { enumerable: true, get: function () { return path_constants_js_1.LEGACY_AUTH_FILENAME; } });
exports.AUTH_STORE_VERSION = 1;
exports.CLAUDE_CLI_PROFILE_ID = "anthropic:claude-cli";
exports.CODEX_CLI_PROFILE_ID = "openai-codex:codex-cli";
exports.OPENAI_CODEX_DEFAULT_PROFILE_ID = "openai-codex:default";
exports.MINIMAX_CLI_PROFILE_ID = "minimax-portal:minimax-cli";
exports.AUTH_STORE_LOCK_OPTIONS = {
    retries: {
        retries: 10,
        factor: 2,
        minTimeout: 100,
        maxTimeout: 10000,
        randomize: true,
    },
    stale: 30000,
};
// Separate from AUTH_STORE_LOCK_OPTIONS for independent tuning: this lock
// serializes the cross-agent OAuth refresh (see issue #26322), whereas
// AUTH_STORE_LOCK_OPTIONS guards per-store file writes. Keeping them
// distinct lets us widen the refresh lock's timeout/retry budget without
// affecting the hot-path auth-store writers.
//
// Invariant: OAUTH_REFRESH_CALL_TIMEOUT_MS < OAUTH_REFRESH_LOCK_OPTIONS.stale
// so a legitimate refresh's critical section always finishes well before
// peers would treat the lock as reclaimable. Violating this invariant re-
// introduces the `refresh_token_reused` race the lock is meant to prevent.
exports.OAUTH_REFRESH_LOCK_OPTIONS = {
    retries: {
        retries: 10,
        factor: 2,
        minTimeout: 100,
        maxTimeout: 10000,
        randomize: true,
    },
    stale: 180000,
};
// Hard upper bound on a single OAuth refresh call (plugin hook + HTTP
// token-exchange). Any refresh that runs longer than this is aborted and
// surfaced as a refresh failure. Keep strictly below
// OAUTH_REFRESH_LOCK_OPTIONS.stale so the lock is never treated as stale
// by a waiter while the owner is still doing legitimate work.
exports.OAUTH_REFRESH_CALL_TIMEOUT_MS = 120000;
exports.EXTERNAL_CLI_SYNC_TTL_MS = 15 * 60 * 1000;
exports.EXTERNAL_CLI_NEAR_EXPIRY_MS = 10 * 60 * 1000;
exports.log = (0, subsystem_js_1.createSubsystemLogger)("agents/auth-profiles");
