"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_GATEWAY_PORT = exports.CONFIG_PATH = exports.STATE_DIR = exports.isNixMode = void 0;
exports.resolveIsNixMode = resolveIsNixMode;
exports.resolveLegacyStateDir = resolveLegacyStateDir;
exports.resolveLegacyStateDirs = resolveLegacyStateDirs;
exports.resolveNewStateDir = resolveNewStateDir;
exports.resolveStateDir = resolveStateDir;
exports.resolveCanonicalConfigPath = resolveCanonicalConfigPath;
exports.resolveConfigPathCandidate = resolveConfigPathCandidate;
exports.resolveConfigPath = resolveConfigPath;
exports.resolveDefaultConfigCandidates = resolveDefaultConfigCandidates;
exports.resolveGatewayLockDir = resolveGatewayLockDir;
exports.resolveOAuthDir = resolveOAuthDir;
exports.resolveOAuthPath = resolveOAuthPath;
exports.resolveGatewayPort = resolveGatewayPort;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const home_dir_js_1 = require("../infra/home-dir.js");
/**
 * Nix mode detection: When OPENCLAW_NIX_MODE=1, the gateway is running under Nix.
 * In this mode:
 * - No auto-install flows should be attempted
 * - Missing dependencies should produce actionable Nix-specific error messages
 * - Config is managed externally (read-only from Nix perspective)
 */
function resolveIsNixMode(env = process.env) {
    return env.OPENCLAW_NIX_MODE === "1";
}
exports.isNixMode = resolveIsNixMode();
// Support the remaining legacy pre-rebrand state dir.
const LEGACY_STATE_DIRNAMES = [".clawdbot"];
const NEW_STATE_DIRNAME = ".openclaw";
const CONFIG_FILENAME = "openclaw.json";
const LEGACY_CONFIG_FILENAMES = ["clawdbot.json"];
function resolveDefaultHomeDir() {
    return (0, home_dir_js_1.resolveRequiredHomeDir)(process.env, node_os_1.default.homedir);
}
/** Build a homedir thunk that respects OPENCLAW_HOME for the given env. */
function envHomedir(env) {
    return () => (0, home_dir_js_1.resolveRequiredHomeDir)(env, node_os_1.default.homedir);
}
function legacyStateDirs(homedir = resolveDefaultHomeDir) {
    return LEGACY_STATE_DIRNAMES.map((dir) => node_path_1.default.join(homedir(), dir));
}
function newStateDir(homedir = resolveDefaultHomeDir) {
    return node_path_1.default.join(homedir(), NEW_STATE_DIRNAME);
}
function resolveLegacyStateDir(homedir = resolveDefaultHomeDir) {
    return legacyStateDirs(homedir)[0] ?? newStateDir(homedir);
}
function resolveLegacyStateDirs(homedir = resolveDefaultHomeDir) {
    return legacyStateDirs(homedir);
}
function resolveNewStateDir(homedir = resolveDefaultHomeDir) {
    return newStateDir(homedir);
}
/**
 * State directory for mutable data (sessions, logs, caches).
 * Can be overridden via OPENCLAW_STATE_DIR.
 * Default: ~/.openclaw
 */
function resolveStateDir(env = process.env, homedir = envHomedir(env)) {
    const effectiveHomedir = () => (0, home_dir_js_1.resolveRequiredHomeDir)(env, homedir);
    const override = env.OPENCLAW_STATE_DIR?.trim();
    if (override) {
        return resolveUserPath(override, env, effectiveHomedir);
    }
    const newDir = newStateDir(effectiveHomedir);
    if (env.OPENCLAW_TEST_FAST === "1") {
        return newDir;
    }
    const legacyDirs = legacyStateDirs(effectiveHomedir);
    const hasNew = node_fs_1.default.existsSync(newDir);
    if (hasNew) {
        return newDir;
    }
    const existingLegacy = legacyDirs.find((dir) => {
        try {
            return node_fs_1.default.existsSync(dir);
        }
        catch {
            return false;
        }
    });
    if (existingLegacy) {
        return existingLegacy;
    }
    return newDir;
}
function resolveUserPath(input, env = process.env, homedir = envHomedir(env)) {
    return (0, home_dir_js_1.resolveHomeRelativePath)(input, { env, homedir });
}
exports.STATE_DIR = resolveStateDir();
/**
 * Config file path (JSON or JSON5).
 * Can be overridden via OPENCLAW_CONFIG_PATH.
 * Default: ~/.openclaw/openclaw.json (or $OPENCLAW_STATE_DIR/openclaw.json)
 */
function resolveCanonicalConfigPath(env = process.env, stateDir = resolveStateDir(env, envHomedir(env))) {
    const override = env.OPENCLAW_CONFIG_PATH?.trim();
    if (override) {
        return resolveUserPath(override, env, envHomedir(env));
    }
    return node_path_1.default.join(stateDir, CONFIG_FILENAME);
}
/**
 * Resolve the active config path by preferring existing config candidates
 * before falling back to the canonical path.
 */
function resolveConfigPathCandidate(env = process.env, homedir = envHomedir(env)) {
    if (env.OPENCLAW_TEST_FAST === "1") {
        return resolveCanonicalConfigPath(env, resolveStateDir(env, homedir));
    }
    const candidates = resolveDefaultConfigCandidates(env, homedir);
    const existing = candidates.find((candidate) => {
        try {
            return node_fs_1.default.existsSync(candidate);
        }
        catch {
            return false;
        }
    });
    if (existing) {
        return existing;
    }
    return resolveCanonicalConfigPath(env, resolveStateDir(env, homedir));
}
/**
 * Active config path (prefers existing config files).
 */
function resolveConfigPath(env = process.env, stateDir = resolveStateDir(env, envHomedir(env)), homedir = envHomedir(env)) {
    const override = env.OPENCLAW_CONFIG_PATH?.trim();
    if (override) {
        return resolveUserPath(override, env, homedir);
    }
    if (env.OPENCLAW_TEST_FAST === "1") {
        return node_path_1.default.join(stateDir, CONFIG_FILENAME);
    }
    const stateOverride = env.OPENCLAW_STATE_DIR?.trim();
    const candidates = [
        node_path_1.default.join(stateDir, CONFIG_FILENAME),
        ...LEGACY_CONFIG_FILENAMES.map((name) => node_path_1.default.join(stateDir, name)),
    ];
    const existing = candidates.find((candidate) => {
        try {
            return node_fs_1.default.existsSync(candidate);
        }
        catch {
            return false;
        }
    });
    if (existing) {
        return existing;
    }
    if (stateOverride) {
        return node_path_1.default.join(stateDir, CONFIG_FILENAME);
    }
    const defaultStateDir = resolveStateDir(env, homedir);
    if (node_path_1.default.resolve(stateDir) === node_path_1.default.resolve(defaultStateDir)) {
        return resolveConfigPathCandidate(env, homedir);
    }
    return node_path_1.default.join(stateDir, CONFIG_FILENAME);
}
exports.CONFIG_PATH = resolveConfigPathCandidate();
/**
 * Resolve default config path candidates across default locations.
 * Order: explicit config path → state-dir-derived paths → new default.
 */
function resolveDefaultConfigCandidates(env = process.env, homedir = envHomedir(env)) {
    const effectiveHomedir = () => (0, home_dir_js_1.resolveRequiredHomeDir)(env, homedir);
    const explicit = env.OPENCLAW_CONFIG_PATH?.trim();
    if (explicit) {
        return [resolveUserPath(explicit, env, effectiveHomedir)];
    }
    const candidates = [];
    const openclawStateDir = env.OPENCLAW_STATE_DIR?.trim();
    if (openclawStateDir) {
        const resolved = resolveUserPath(openclawStateDir, env, effectiveHomedir);
        candidates.push(node_path_1.default.join(resolved, CONFIG_FILENAME));
        candidates.push(...LEGACY_CONFIG_FILENAMES.map((name) => node_path_1.default.join(resolved, name)));
    }
    const defaultDirs = [newStateDir(effectiveHomedir), ...legacyStateDirs(effectiveHomedir)];
    for (const dir of defaultDirs) {
        candidates.push(node_path_1.default.join(dir, CONFIG_FILENAME));
        candidates.push(...LEGACY_CONFIG_FILENAMES.map((name) => node_path_1.default.join(dir, name)));
    }
    return candidates;
}
exports.DEFAULT_GATEWAY_PORT = 18789;
/**
 * Gateway lock directory (ephemeral).
 * Default: os.tmpdir()/openclaw-<uid> (uid suffix when available).
 */
function resolveGatewayLockDir(tmpdir = node_os_1.default.tmpdir) {
    const base = tmpdir();
    const uid = typeof process.getuid === "function" ? process.getuid() : undefined;
    const suffix = uid != null ? `openclaw-${uid}` : "openclaw";
    return node_path_1.default.join(base, suffix);
}
const OAUTH_FILENAME = "oauth.json";
/**
 * OAuth credentials storage directory.
 *
 * Precedence:
 * - `OPENCLAW_OAUTH_DIR` (explicit override)
 * - `$*_STATE_DIR/credentials` (canonical server/default)
 */
function resolveOAuthDir(env = process.env, stateDir = resolveStateDir(env, envHomedir(env))) {
    const override = env.OPENCLAW_OAUTH_DIR?.trim();
    if (override) {
        return resolveUserPath(override, env, envHomedir(env));
    }
    return node_path_1.default.join(stateDir, "credentials");
}
function resolveOAuthPath(env = process.env, stateDir = resolveStateDir(env, envHomedir(env))) {
    return node_path_1.default.join(resolveOAuthDir(env, stateDir), OAUTH_FILENAME);
}
function parseGatewayPortEnvValue(raw) {
    const trimmed = raw?.trim();
    if (!trimmed) {
        return null;
    }
    if (/^\d+$/.test(trimmed)) {
        const parsed = Number.parseInt(trimmed, 10);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    }
    // Docker Compose publish strings can leak into host CLI env loading via repo `.env`,
    // for example `127.0.0.1:18789` or `[::1]:18789`. Accept only explicit host:port forms.
    const bracketedIpv6Match = trimmed.match(/^\[[^\]]+\]:(\d+)$/);
    if (bracketedIpv6Match?.[1]) {
        const parsed = Number.parseInt(bracketedIpv6Match[1], 10);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    }
    const firstColon = trimmed.indexOf(":");
    const lastColon = trimmed.lastIndexOf(":");
    if (firstColon <= 0 || firstColon !== lastColon) {
        return null;
    }
    const suffix = trimmed.slice(firstColon + 1);
    if (!/^\d+$/.test(suffix)) {
        return null;
    }
    const parsed = Number.parseInt(suffix, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
function resolveGatewayPort(cfg, env = process.env) {
    const envRaw = env.OPENCLAW_GATEWAY_PORT?.trim();
    const envPort = parseGatewayPortEnvValue(envRaw);
    if (envPort !== null) {
        return envPort;
    }
    const configPort = cfg?.gateway?.port;
    if (typeof configPort === "number" && Number.isFinite(configPort)) {
        if (configPort > 0) {
            return configPort;
        }
    }
    return exports.DEFAULT_GATEWAY_PORT;
}
