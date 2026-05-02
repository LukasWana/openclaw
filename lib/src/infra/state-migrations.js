"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetAutoMigrateLegacyStateForTest = resetAutoMigrateLegacyStateForTest;
exports.resetAutoMigrateLegacyAgentDirForTest = resetAutoMigrateLegacyAgentDirForTest;
exports.resetAutoMigrateLegacyStateDirForTest = resetAutoMigrateLegacyStateDirForTest;
exports.autoMigrateLegacyStateDir = autoMigrateLegacyStateDir;
exports.detectLegacyStateMigrations = detectLegacyStateMigrations;
exports.migrateLegacyAgentDir = migrateLegacyAgentDir;
exports.runLegacyStateMigrations = runLegacyStateMigrations;
exports.autoMigrateLegacyAgentDir = autoMigrateLegacyAgentDir;
exports.migrateOrphanedSessionKeys = migrateOrphanedSessionKeys;
exports.autoMigrateLegacyState = autoMigrateLegacyState;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../agents/agent-scope.js");
const bundled_js_1 = require("../channels/plugins/bundled.js");
const paths_js_1 = require("../config/paths.js");
const sessions_js_1 = require("../config/sessions.js");
const main_session_js_1 = require("../config/sessions/main-session.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const home_dir_js_1 = require("./home-dir.js");
const path_safety_js_1 = require("./path-safety.js");
const state_migrations_fs_js_1 = require("./state-migrations.fs.js");
let autoMigrateChecked = false;
let autoMigrateStateDirChecked = false;
let cachedLegacySessionSurfaces = null;
function getLegacySessionSurfaces() {
    // Legacy migrations run on cold doctor/startup paths. Prefer the narrower
    // setup plugin surface here so session-key cleanup does not materialize full
    // bundled channel runtimes.
    cachedLegacySessionSurfaces ?? (cachedLegacySessionSurfaces = [...(0, bundled_js_1.listBundledChannelLegacySessionSurfaces)()]);
    return cachedLegacySessionSurfaces;
}
function isSurfaceGroupKey(key) {
    return key.includes(":group:") || key.includes(":channel:");
}
function isLegacyGroupKey(key) {
    const trimmed = key.trim();
    if (!trimmed) {
        return false;
    }
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
    if (lower.startsWith("group:") || lower.startsWith("channel:")) {
        return true;
    }
    for (const surface of getLegacySessionSurfaces()) {
        if (surface.isLegacyGroupSessionKey?.(trimmed)) {
            return true;
        }
    }
    return false;
}
function buildLegacyMigrationPreview(plan) {
    return `- ${plan.label}: ${plan.sourcePath} → ${plan.targetPath}`;
}
async function runLegacyMigrationPlans(plans) {
    const changes = [];
    const warnings = [];
    for (const plan of plans) {
        if ((0, state_migrations_fs_js_1.fileExists)(plan.targetPath)) {
            continue;
        }
        try {
            (0, state_migrations_fs_js_1.ensureDir)(node_path_1.default.dirname(plan.targetPath));
            if (plan.kind === "move") {
                node_fs_1.default.renameSync(plan.sourcePath, plan.targetPath);
                changes.push(`Moved ${plan.label} → ${plan.targetPath}`);
            }
            else {
                node_fs_1.default.copyFileSync(plan.sourcePath, plan.targetPath);
                changes.push(`Copied ${plan.label} → ${plan.targetPath}`);
            }
        }
        catch (err) {
            warnings.push(`Failed migrating ${plan.label} (${plan.sourcePath}): ${String(err)}`);
        }
    }
    return { changes, warnings };
}
function canonicalizeSessionKeyForAgent(params) {
    const agentId = (0, session_key_js_1.normalizeAgentId)(params.agentId);
    const raw = params.key.trim();
    if (!raw) {
        return raw;
    }
    const rawLower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    if (rawLower === "global" || rawLower === "unknown") {
        return rawLower;
    }
    // When shared-store guard is active, do not remap keys that belong to a
    // different agent — they are legitimate records for that agent, not orphans.
    // Without this check, canonicalizeMainSessionAlias (which now recognises
    // legacy agent:main:* aliases) would rewrite them before the
    // skipCrossAgentRemap guard below has a chance to block it.
    if (params.skipCrossAgentRemap) {
        const parsed = (0, session_key_js_1.parseAgentSessionKey)(raw);
        if (parsed && (0, session_key_js_1.normalizeAgentId)(parsed.agentId) !== agentId) {
            return rawLower;
        }
        if (agentId !== session_key_js_1.DEFAULT_AGENT_ID &&
            (rawLower === session_key_js_1.DEFAULT_MAIN_KEY || rawLower === params.mainKey)) {
            return rawLower;
        }
    }
    const canonicalMain = (0, main_session_js_1.canonicalizeMainSessionAlias)({
        cfg: { session: { scope: params.scope, mainKey: params.mainKey } },
        agentId,
        sessionKey: raw,
    });
    if (canonicalMain !== raw) {
        return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(canonicalMain);
    }
    // Handle cross-agent orphaned main-session keys: "agent:main:main" or
    // "agent:main:<mainKey>" in a store belonging to a different agent (e.g.
    // "ops"). Only remap provable orphan aliases — other agent:main:* keys
    // (hooks, subagents, cron, per-sender) may be intentional cross-agent
    // references and must not be touched (#29683).
    const defaultPrefix = `agent:${session_key_js_1.DEFAULT_AGENT_ID}:`;
    if (rawLower.startsWith(defaultPrefix) &&
        agentId !== session_key_js_1.DEFAULT_AGENT_ID &&
        !params.skipCrossAgentRemap) {
        const rest = rawLower.slice(defaultPrefix.length);
        const isOrphanAlias = rest === session_key_js_1.DEFAULT_MAIN_KEY || rest === params.mainKey;
        if (isOrphanAlias) {
            const remapped = `agent:${agentId}:${rest}`;
            const canonicalized = (0, main_session_js_1.canonicalizeMainSessionAlias)({
                cfg: { session: { scope: params.scope, mainKey: params.mainKey } },
                agentId,
                sessionKey: remapped,
            });
            return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(canonicalized);
        }
    }
    if (rawLower.startsWith("agent:")) {
        return rawLower;
    }
    if (rawLower.startsWith("subagent:")) {
        const rest = raw.slice("subagent:".length);
        return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(`agent:${agentId}:subagent:${rest}`);
    }
    // Channel-owned legacy shapes must win before the generic group/channel
    // fallback. WhatsApp shipped channel-qualified group sessions, so
    // `group:123@g.us` must canonicalize to `...:whatsapp:group:...`, not the
    // generic `...:unknown:group:...` bucket.
    for (const surface of getLegacySessionSurfaces()) {
        const canonicalized = surface.canonicalizeLegacySessionKey?.({
            key: raw,
            agentId,
        });
        const normalizedCanonicalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(canonicalized);
        if (normalizedCanonicalized) {
            return normalizedCanonicalized;
        }
    }
    if (rawLower.startsWith("group:") || rawLower.startsWith("channel:")) {
        return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(`agent:${agentId}:unknown:${raw}`);
    }
    if (isSurfaceGroupKey(raw)) {
        return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(`agent:${agentId}:${raw}`);
    }
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(`agent:${agentId}:${raw}`);
}
function pickLatestLegacyDirectEntry(store) {
    let best = null;
    let bestUpdated = -1;
    for (const [key, entry] of Object.entries(store)) {
        if (!entry || typeof entry !== "object") {
            continue;
        }
        const normalized = key.trim();
        if (!normalized) {
            continue;
        }
        if (normalized === "global") {
            continue;
        }
        if (normalized.startsWith("agent:")) {
            continue;
        }
        if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalized).startsWith("subagent:")) {
            continue;
        }
        if (isLegacyGroupKey(normalized) || isSurfaceGroupKey(normalized)) {
            continue;
        }
        const updatedAt = typeof entry.updatedAt === "number" ? entry.updatedAt : 0;
        if (updatedAt > bestUpdated) {
            bestUpdated = updatedAt;
            best = entry;
        }
    }
    return best;
}
function normalizeSessionEntry(entry) {
    const sessionId = typeof entry.sessionId === "string" ? entry.sessionId : null;
    if (!sessionId) {
        return null;
    }
    const updatedAt = typeof entry.updatedAt === "number" && Number.isFinite(entry.updatedAt)
        ? entry.updatedAt
        : Date.now();
    const normalized = { ...entry, sessionId, updatedAt };
    const rec = normalized;
    if (typeof rec.groupChannel !== "string" && typeof rec.room === "string") {
        rec.groupChannel = rec.room;
    }
    delete rec.room;
    return normalized;
}
function resolveUpdatedAt(entry) {
    return typeof entry.updatedAt === "number" && Number.isFinite(entry.updatedAt)
        ? entry.updatedAt
        : 0;
}
function mergeSessionEntry(params) {
    if (!params.existing) {
        return params.incoming;
    }
    const existingUpdated = resolveUpdatedAt(params.existing);
    const incomingUpdated = resolveUpdatedAt(params.incoming);
    if (incomingUpdated > existingUpdated) {
        return params.incoming;
    }
    if (incomingUpdated < existingUpdated) {
        return params.existing;
    }
    return params.preferIncomingOnTie ? params.incoming : params.existing;
}
function canonicalizeSessionStore(params) {
    const canonical = {};
    const meta = new Map();
    const legacyKeys = [];
    for (const [key, entry] of Object.entries(params.store)) {
        if (!entry || typeof entry !== "object") {
            continue;
        }
        const canonicalKey = canonicalizeSessionKeyForAgent({
            key,
            agentId: params.agentId,
            mainKey: params.mainKey,
            scope: params.scope,
            skipCrossAgentRemap: params.skipCrossAgentRemap,
        });
        const isCanonical = canonicalKey === key;
        if (!isCanonical) {
            legacyKeys.push(key);
        }
        const existing = canonical[canonicalKey];
        if (!existing) {
            canonical[canonicalKey] = entry;
            meta.set(canonicalKey, { isCanonical, updatedAt: resolveUpdatedAt(entry) });
            continue;
        }
        const existingMeta = meta.get(canonicalKey);
        const incomingUpdated = resolveUpdatedAt(entry);
        const existingUpdated = existingMeta?.updatedAt ?? resolveUpdatedAt(existing);
        if (incomingUpdated > existingUpdated) {
            canonical[canonicalKey] = entry;
            meta.set(canonicalKey, { isCanonical, updatedAt: incomingUpdated });
            continue;
        }
        if (incomingUpdated < existingUpdated) {
            continue;
        }
        if (existingMeta?.isCanonical && !isCanonical) {
            continue;
        }
        if (!existingMeta?.isCanonical && isCanonical) {
            canonical[canonicalKey] = entry;
            meta.set(canonicalKey, { isCanonical, updatedAt: incomingUpdated });
            continue;
        }
    }
    return { store: canonical, legacyKeys };
}
function listLegacySessionKeys(params) {
    const legacy = [];
    for (const key of Object.keys(params.store)) {
        const canonical = canonicalizeSessionKeyForAgent({
            key,
            agentId: params.agentId,
            mainKey: params.mainKey,
            scope: params.scope,
        });
        if (canonical !== key) {
            legacy.push(key);
        }
    }
    return legacy;
}
function emptyDirOrMissing(dir) {
    if (!(0, state_migrations_fs_js_1.existsDir)(dir)) {
        return true;
    }
    return (0, state_migrations_fs_js_1.safeReadDir)(dir).length === 0;
}
function removeDirIfEmpty(dir) {
    if (!(0, state_migrations_fs_js_1.existsDir)(dir)) {
        return;
    }
    if (!emptyDirOrMissing(dir)) {
        return;
    }
    try {
        node_fs_1.default.rmdirSync(dir);
    }
    catch {
        // ignore
    }
}
function resetAutoMigrateLegacyStateForTest() {
    autoMigrateChecked = false;
    cachedLegacySessionSurfaces = null;
}
function resetAutoMigrateLegacyAgentDirForTest() {
    resetAutoMigrateLegacyStateForTest();
}
function resetAutoMigrateLegacyStateDirForTest() {
    autoMigrateStateDirChecked = false;
}
function resolveSymlinkTarget(linkPath) {
    try {
        const target = node_fs_1.default.readlinkSync(linkPath);
        return node_path_1.default.resolve(node_path_1.default.dirname(linkPath), target);
    }
    catch {
        return null;
    }
}
function formatStateDirMigration(legacyDir, targetDir) {
    return `State dir: ${legacyDir} → ${targetDir} (legacy path now symlinked)`;
}
function isDirPath(filePath) {
    try {
        return node_fs_1.default.statSync(filePath).isDirectory();
    }
    catch {
        return false;
    }
}
function isLegacyTreeSymlinkMirror(currentDir, realTargetDir) {
    let entries;
    try {
        entries = node_fs_1.default.readdirSync(currentDir, { withFileTypes: true });
    }
    catch {
        return false;
    }
    if (entries.length === 0) {
        return false;
    }
    for (const entry of entries) {
        const entryPath = node_path_1.default.join(currentDir, entry.name);
        let stat;
        try {
            stat = node_fs_1.default.lstatSync(entryPath);
        }
        catch {
            return false;
        }
        if (stat.isSymbolicLink()) {
            const resolvedTarget = resolveSymlinkTarget(entryPath);
            if (!resolvedTarget) {
                return false;
            }
            let resolvedRealTarget;
            try {
                resolvedRealTarget = node_fs_1.default.realpathSync(resolvedTarget);
            }
            catch {
                return false;
            }
            if (!(0, path_safety_js_1.isWithinDir)(realTargetDir, resolvedRealTarget)) {
                return false;
            }
            continue;
        }
        if (stat.isDirectory()) {
            if (!isLegacyTreeSymlinkMirror(entryPath, realTargetDir)) {
                return false;
            }
            continue;
        }
        return false;
    }
    return true;
}
function isLegacyDirSymlinkMirror(legacyDir, targetDir) {
    let realTargetDir;
    try {
        realTargetDir = node_fs_1.default.realpathSync(targetDir);
    }
    catch {
        return false;
    }
    return isLegacyTreeSymlinkMirror(legacyDir, realTargetDir);
}
async function autoMigrateLegacyStateDir(params) {
    if (autoMigrateStateDirChecked) {
        return { migrated: false, skipped: true, changes: [], warnings: [] };
    }
    autoMigrateStateDirChecked = true;
    const env = params.env ?? process.env;
    if (env.OPENCLAW_STATE_DIR?.trim()) {
        return { migrated: false, skipped: true, changes: [], warnings: [] };
    }
    const homedir = params.homedir ?? node_os_1.default.homedir;
    const targetDir = (0, paths_js_1.resolveNewStateDir)(homedir);
    const legacyDirs = (0, paths_js_1.resolveLegacyStateDirs)(homedir);
    let legacyDir = legacyDirs.find((dir) => {
        try {
            return node_fs_1.default.existsSync(dir);
        }
        catch {
            return false;
        }
    });
    const warnings = [];
    const changes = [];
    let legacyStat = null;
    try {
        legacyStat = legacyDir ? node_fs_1.default.lstatSync(legacyDir) : null;
    }
    catch {
        legacyStat = null;
    }
    if (!legacyStat) {
        return { migrated: false, skipped: false, changes, warnings };
    }
    if (!legacyStat.isDirectory() && !legacyStat.isSymbolicLink()) {
        warnings.push(`Legacy state path is not a directory: ${legacyDir}`);
        return { migrated: false, skipped: false, changes, warnings };
    }
    let symlinkDepth = 0;
    while (legacyStat.isSymbolicLink()) {
        const legacyTarget = legacyDir ? resolveSymlinkTarget(legacyDir) : null;
        if (!legacyTarget) {
            warnings.push(`Legacy state dir is a symlink (${legacyDir ?? "unknown"}); could not resolve target.`);
            return { migrated: false, skipped: false, changes, warnings };
        }
        if (node_path_1.default.resolve(legacyTarget) === node_path_1.default.resolve(targetDir)) {
            return { migrated: false, skipped: false, changes, warnings };
        }
        if (legacyDirs.some((dir) => node_path_1.default.resolve(dir) === node_path_1.default.resolve(legacyTarget))) {
            legacyDir = legacyTarget;
            try {
                legacyStat = node_fs_1.default.lstatSync(legacyDir);
            }
            catch {
                legacyStat = null;
            }
            if (!legacyStat) {
                warnings.push(`Legacy state dir missing after symlink resolution: ${legacyDir}`);
                return { migrated: false, skipped: false, changes, warnings };
            }
            if (!legacyStat.isDirectory() && !legacyStat.isSymbolicLink()) {
                warnings.push(`Legacy state path is not a directory: ${legacyDir}`);
                return { migrated: false, skipped: false, changes, warnings };
            }
            symlinkDepth += 1;
            if (symlinkDepth > 2) {
                warnings.push(`Legacy state dir symlink chain too deep: ${legacyDir}`);
                return { migrated: false, skipped: false, changes, warnings };
            }
            continue;
        }
        warnings.push(`Legacy state dir is a symlink (${legacyDir ?? "unknown"} → ${legacyTarget}); skipping auto-migration.`);
        return { migrated: false, skipped: false, changes, warnings };
    }
    if (isDirPath(targetDir)) {
        if (legacyDir && isLegacyDirSymlinkMirror(legacyDir, targetDir)) {
            return { migrated: false, skipped: false, changes, warnings };
        }
        warnings.push(`State dir migration skipped: target already exists (${targetDir}). Remove or merge manually.`);
        return { migrated: false, skipped: false, changes, warnings };
    }
    try {
        if (!legacyDir) {
            throw new Error("Legacy state dir not found");
        }
        node_fs_1.default.renameSync(legacyDir, targetDir);
    }
    catch (err) {
        warnings.push(`Failed to move legacy state dir (${legacyDir ?? "unknown"} → ${targetDir}): ${String(err)}`);
        return { migrated: false, skipped: false, changes, warnings };
    }
    try {
        if (!legacyDir) {
            throw new Error("Legacy state dir not found");
        }
        node_fs_1.default.symlinkSync(targetDir, legacyDir, "dir");
        changes.push(formatStateDirMigration(legacyDir, targetDir));
    }
    catch (err) {
        try {
            if (process.platform === "win32") {
                if (!legacyDir) {
                    throw new Error("Legacy state dir not found", { cause: err });
                }
                node_fs_1.default.symlinkSync(targetDir, legacyDir, "junction");
                changes.push(formatStateDirMigration(legacyDir, targetDir));
            }
            else {
                throw err;
            }
        }
        catch (fallbackErr) {
            try {
                if (!legacyDir) {
                    throw new Error("Legacy state dir not found", { cause: fallbackErr });
                }
                node_fs_1.default.renameSync(targetDir, legacyDir);
                warnings.push(`State dir migration rolled back (failed to link legacy path): ${String(fallbackErr)}`);
                return { migrated: false, skipped: false, changes: [], warnings };
            }
            catch (rollbackErr) {
                warnings.push(`State dir moved but failed to link legacy path (${legacyDir ?? "unknown"} → ${targetDir}): ${String(fallbackErr)}`);
                warnings.push(`Rollback failed; set OPENCLAW_STATE_DIR=${targetDir} to avoid split state: ${String(rollbackErr)}`);
                changes.push(`State dir: ${legacyDir ?? "unknown"} → ${targetDir}`);
            }
        }
    }
    return { migrated: changes.length > 0, skipped: false, changes, warnings };
}
async function collectChannelLegacyStateMigrationPlans(params) {
    const plans = [];
    // Legacy state detection belongs on a narrow setup-entry surface so doctor
    // does not cold-load unrelated runtime channel code.
    const detectors = (0, bundled_js_1.listBundledChannelLegacyStateMigrationDetectors)();
    for (const detectLegacyStateMigrations of detectors) {
        const detected = await detectLegacyStateMigrations({
            cfg: params.cfg,
            env: params.env,
            stateDir: params.stateDir,
            oauthDir: params.oauthDir,
        });
        if (detected?.length) {
            plans.push(...detected);
        }
    }
    return plans;
}
async function detectLegacyStateMigrations(params) {
    const env = params.env ?? process.env;
    const homedir = params.homedir ?? node_os_1.default.homedir;
    const stateDir = (0, paths_js_1.resolveStateDir)(env, homedir);
    const oauthDir = (0, paths_js_1.resolveOAuthDir)(env, stateDir);
    const targetAgentId = (0, session_key_js_1.normalizeAgentId)((0, agent_scope_js_1.resolveDefaultAgentId)(params.cfg));
    const rawMainKey = params.cfg.session?.mainKey;
    const targetMainKey = typeof rawMainKey === "string" && rawMainKey.trim().length > 0
        ? rawMainKey.trim()
        : session_key_js_1.DEFAULT_MAIN_KEY;
    const targetScope = params.cfg.session?.scope;
    const sessionsLegacyDir = node_path_1.default.join(stateDir, "sessions");
    const sessionsLegacyStorePath = node_path_1.default.join(sessionsLegacyDir, "sessions.json");
    const sessionsTargetDir = node_path_1.default.join(stateDir, "agents", targetAgentId, "sessions");
    const sessionsTargetStorePath = node_path_1.default.join(sessionsTargetDir, "sessions.json");
    const legacySessionEntries = (0, state_migrations_fs_js_1.safeReadDir)(sessionsLegacyDir);
    const hasLegacySessions = (0, state_migrations_fs_js_1.fileExists)(sessionsLegacyStorePath) ||
        legacySessionEntries.some((e) => e.isFile() && e.name.endsWith(".jsonl"));
    const targetSessionParsed = (0, state_migrations_fs_js_1.fileExists)(sessionsTargetStorePath)
        ? (0, state_migrations_fs_js_1.readSessionStoreJson5)(sessionsTargetStorePath)
        : { store: {}, ok: true };
    const legacyKeys = targetSessionParsed.ok
        ? listLegacySessionKeys({
            store: targetSessionParsed.store,
            agentId: targetAgentId,
            mainKey: targetMainKey,
            scope: targetScope,
        })
        : [];
    const legacyAgentDir = node_path_1.default.join(stateDir, "agent");
    const targetAgentDir = node_path_1.default.join(stateDir, "agents", targetAgentId, "agent");
    const hasLegacyAgentDir = (0, state_migrations_fs_js_1.existsDir)(legacyAgentDir);
    const channelPlans = await collectChannelLegacyStateMigrationPlans({
        cfg: params.cfg,
        env,
        stateDir,
        oauthDir,
    });
    const preview = [];
    if (hasLegacySessions) {
        preview.push(`- Sessions: ${sessionsLegacyDir} → ${sessionsTargetDir}`);
    }
    if (legacyKeys.length > 0) {
        preview.push(`- Sessions: canonicalize legacy keys in ${sessionsTargetStorePath}`);
    }
    if (hasLegacyAgentDir) {
        preview.push(`- Agent dir: ${legacyAgentDir} → ${targetAgentDir}`);
    }
    if (channelPlans.length > 0) {
        preview.push(...channelPlans.map(buildLegacyMigrationPreview));
    }
    return {
        targetAgentId,
        targetMainKey,
        targetScope,
        stateDir,
        oauthDir,
        sessions: {
            legacyDir: sessionsLegacyDir,
            legacyStorePath: sessionsLegacyStorePath,
            targetDir: sessionsTargetDir,
            targetStorePath: sessionsTargetStorePath,
            hasLegacy: hasLegacySessions || legacyKeys.length > 0,
            legacyKeys,
        },
        agentDir: {
            legacyDir: legacyAgentDir,
            targetDir: targetAgentDir,
            hasLegacy: hasLegacyAgentDir,
        },
        channelPlans: {
            hasLegacy: channelPlans.length > 0,
            plans: channelPlans,
        },
        preview,
    };
}
async function migrateLegacySessions(detected, now) {
    const changes = [];
    const warnings = [];
    if (!detected.sessions.hasLegacy) {
        return { changes, warnings };
    }
    (0, state_migrations_fs_js_1.ensureDir)(detected.sessions.targetDir);
    const legacyParsed = (0, state_migrations_fs_js_1.fileExists)(detected.sessions.legacyStorePath)
        ? (0, state_migrations_fs_js_1.readSessionStoreJson5)(detected.sessions.legacyStorePath)
        : { store: {}, ok: true };
    const targetParsed = (0, state_migrations_fs_js_1.fileExists)(detected.sessions.targetStorePath)
        ? (0, state_migrations_fs_js_1.readSessionStoreJson5)(detected.sessions.targetStorePath)
        : { store: {}, ok: true };
    const legacyStore = legacyParsed.store;
    const targetStore = targetParsed.store;
    const canonicalizedTarget = canonicalizeSessionStore({
        store: targetStore,
        agentId: detected.targetAgentId,
        mainKey: detected.targetMainKey,
        scope: detected.targetScope,
    });
    const canonicalizedLegacy = canonicalizeSessionStore({
        store: legacyStore,
        agentId: detected.targetAgentId,
        mainKey: detected.targetMainKey,
        scope: detected.targetScope,
    });
    const merged = { ...canonicalizedTarget.store };
    for (const [key, entry] of Object.entries(canonicalizedLegacy.store)) {
        merged[key] = mergeSessionEntry({
            existing: merged[key],
            incoming: entry,
            preferIncomingOnTie: false,
        });
    }
    const mainKey = (0, session_key_js_1.buildAgentMainSessionKey)({
        agentId: detected.targetAgentId,
        mainKey: detected.targetMainKey,
    });
    if (!merged[mainKey]) {
        const latest = pickLatestLegacyDirectEntry(legacyStore);
        if (latest?.sessionId) {
            merged[mainKey] = latest;
            changes.push(`Migrated latest direct-chat session → ${mainKey}`);
        }
    }
    if (!legacyParsed.ok) {
        warnings.push(`Legacy sessions store unreadable; left in place at ${detected.sessions.legacyStorePath}`);
    }
    if ((legacyParsed.ok || targetParsed.ok) &&
        (Object.keys(legacyStore).length > 0 || Object.keys(targetStore).length > 0)) {
        const normalized = {};
        for (const [key, entry] of Object.entries(merged)) {
            const normalizedEntry = normalizeSessionEntry(entry);
            if (!normalizedEntry) {
                continue;
            }
            normalized[key] = normalizedEntry;
        }
        await (0, sessions_js_1.saveSessionStore)(detected.sessions.targetStorePath, normalized, {
            skipMaintenance: true,
        });
        changes.push(`Merged sessions store → ${detected.sessions.targetStorePath}`);
        if (canonicalizedTarget.legacyKeys.length > 0) {
            changes.push(`Canonicalized ${canonicalizedTarget.legacyKeys.length} legacy session key(s)`);
        }
    }
    const entries = (0, state_migrations_fs_js_1.safeReadDir)(detected.sessions.legacyDir);
    for (const entry of entries) {
        if (!entry.isFile()) {
            continue;
        }
        if (entry.name === "sessions.json") {
            continue;
        }
        const from = node_path_1.default.join(detected.sessions.legacyDir, entry.name);
        const to = node_path_1.default.join(detected.sessions.targetDir, entry.name);
        if ((0, state_migrations_fs_js_1.fileExists)(to)) {
            continue;
        }
        try {
            node_fs_1.default.renameSync(from, to);
            changes.push(`Moved ${entry.name} → agents/${detected.targetAgentId}/sessions`);
        }
        catch (err) {
            warnings.push(`Failed moving ${from}: ${String(err)}`);
        }
    }
    if (legacyParsed.ok) {
        try {
            if ((0, state_migrations_fs_js_1.fileExists)(detected.sessions.legacyStorePath)) {
                node_fs_1.default.rmSync(detected.sessions.legacyStorePath, { force: true });
            }
        }
        catch {
            // ignore
        }
    }
    removeDirIfEmpty(detected.sessions.legacyDir);
    const legacyLeft = (0, state_migrations_fs_js_1.safeReadDir)(detected.sessions.legacyDir).filter((e) => e.isFile());
    if (legacyLeft.length > 0) {
        const backupDir = `${detected.sessions.legacyDir}.legacy-${now()}`;
        try {
            node_fs_1.default.renameSync(detected.sessions.legacyDir, backupDir);
            warnings.push(`Left legacy sessions at ${backupDir}`);
        }
        catch {
            // ignore
        }
    }
    return { changes, warnings };
}
async function migrateLegacyAgentDir(detected, now) {
    const changes = [];
    const warnings = [];
    if (!detected.agentDir.hasLegacy) {
        return { changes, warnings };
    }
    (0, state_migrations_fs_js_1.ensureDir)(detected.agentDir.targetDir);
    const entries = (0, state_migrations_fs_js_1.safeReadDir)(detected.agentDir.legacyDir);
    for (const entry of entries) {
        const from = node_path_1.default.join(detected.agentDir.legacyDir, entry.name);
        const to = node_path_1.default.join(detected.agentDir.targetDir, entry.name);
        if (node_fs_1.default.existsSync(to)) {
            continue;
        }
        try {
            node_fs_1.default.renameSync(from, to);
            changes.push(`Moved agent file ${entry.name} → agents/${detected.targetAgentId}/agent`);
        }
        catch (err) {
            warnings.push(`Failed moving ${from}: ${String(err)}`);
        }
    }
    removeDirIfEmpty(detected.agentDir.legacyDir);
    if (!emptyDirOrMissing(detected.agentDir.legacyDir)) {
        const backupDir = node_path_1.default.join(detected.stateDir, "agents", detected.targetAgentId, `agent.legacy-${now()}`);
        try {
            node_fs_1.default.renameSync(detected.agentDir.legacyDir, backupDir);
            warnings.push(`Left legacy agent dir at ${backupDir}`);
        }
        catch (err) {
            warnings.push(`Failed relocating legacy agent dir: ${String(err)}`);
        }
    }
    return { changes, warnings };
}
async function migrateChannelLegacyStatePlans(detected) {
    const changes = [];
    const warnings = [];
    if (!detected.channelPlans.hasLegacy) {
        return { changes, warnings };
    }
    return await runLegacyMigrationPlans(detected.channelPlans.plans);
}
async function runLegacyStateMigrations(params) {
    const now = params.now ?? (() => Date.now());
    const detected = params.detected;
    const sessions = await migrateLegacySessions(detected, now);
    const agentDir = await migrateLegacyAgentDir(detected, now);
    const channelPlans = await migrateChannelLegacyStatePlans(detected);
    return {
        changes: [...sessions.changes, ...agentDir.changes, ...channelPlans.changes],
        warnings: [...sessions.warnings, ...agentDir.warnings, ...channelPlans.warnings],
    };
}
async function autoMigrateLegacyAgentDir(params) {
    return await autoMigrateLegacyState(params);
}
/**
 * Canonicalize orphaned raw session keys in all known agent session stores.
 *
 * Keys written by resolveSessionKey() used DEFAULT_AGENT_ID="main" regardless
 * of the configured default agent; reads always use resolveSessionStoreKey()
 * which canonicalizes via canonicalizeMainSessionAlias. This migration renames
 * any orphaned raw keys to their canonical form in-place, merging with any
 * existing canonical entry by preferring the most recently updated.
 *
 * Safe to run multiple times (idempotent). See #29683.
 */
async function migrateOrphanedSessionKeys(params) {
    const changes = [];
    const warnings = [];
    const env = params.env ?? process.env;
    const stateDir = (0, paths_js_1.resolveStateDir)(env);
    const agentId = (0, session_key_js_1.normalizeAgentId)((0, agent_scope_js_1.resolveDefaultAgentId)(params.cfg));
    const mainKey = (0, session_key_js_1.normalizeMainKey)(params.cfg.session?.mainKey);
    const scope = params.cfg.session?.scope;
    const storeConfig = params.cfg.session?.store;
    // Collect all known agent store paths with their owning agentIds.
    // A single path may be shared by multiple agents when session.store
    // does not contain {agentId}.
    const storeMap = new Map();
    const addToStoreMap = (p, id) => {
        const existing = storeMap.get(p);
        if (existing) {
            existing.add(id);
        }
        else {
            storeMap.set(p, new Set([id]));
        }
    };
    // Default agent store.
    const defaultStorePath = storeConfig
        ? resolveStorePathFromTemplate(storeConfig, agentId, env)
        : node_path_1.default.join(stateDir, "agents", agentId, "sessions", "sessions.json");
    addToStoreMap(defaultStorePath, agentId);
    // Configured agents.
    for (const entry of params.cfg.agents?.list ?? []) {
        if (entry?.id) {
            const id = (0, session_key_js_1.normalizeAgentId)(entry.id);
            const p = storeConfig
                ? resolveStorePathFromTemplate(storeConfig, id, env)
                : node_path_1.default.join(stateDir, "agents", id, "sessions", "sessions.json");
            addToStoreMap(p, id);
        }
    }
    // Agent directories present on disk.
    // This only covers the standard state-dir layout so we can still pick up
    // orphaned stores left behind by older configs. Active custom-template paths
    // are already covered by the configured-agents loop above.
    const agentsDir = node_path_1.default.join(stateDir, "agents");
    if ((0, state_migrations_fs_js_1.existsDir)(agentsDir)) {
        for (const dirEntry of (0, state_migrations_fs_js_1.safeReadDir)(agentsDir)) {
            if (dirEntry.isDirectory()) {
                const diskAgentId = (0, session_key_js_1.normalizeAgentId)(dirEntry.name);
                if (diskAgentId) {
                    const diskPath = node_path_1.default.join(agentsDir, diskAgentId, "sessions", "sessions.json");
                    addToStoreMap(diskPath, diskAgentId);
                }
            }
        }
    }
    for (const [storePath, storeAgentIds] of storeMap) {
        if (!(0, state_migrations_fs_js_1.fileExists)(storePath)) {
            continue;
        }
        let parsed;
        try {
            parsed = (0, state_migrations_fs_js_1.readSessionStoreJson5)(storePath);
        }
        catch (err) {
            warnings.push(`Could not read ${storePath}: ${String(err)}`);
            continue;
        }
        if (!parsed.ok) {
            continue;
        }
        // When multiple agents share a single store file (session.store without
        // {agentId}), run canonicalization once per agent so each agent's keys are
        // handled correctly. Skip cross-agent "agent:main:*" remapping when "main"
        // is a legitimate configured agent to avoid merging its data into another
        // agent's namespace.
        let working = parsed.store;
        let totalLegacy = 0;
        for (const storeAgentId of storeAgentIds) {
            const { store: canonicalized, legacyKeys } = canonicalizeSessionStore({
                store: working,
                agentId: storeAgentId,
                mainKey,
                scope,
                // When multiple agents share the store and "main" is one of them,
                // agent:main:* keys are legitimate — don't cross-agent remap them.
                skipCrossAgentRemap: storeAgentIds.size > 1 && storeAgentIds.has(session_key_js_1.DEFAULT_AGENT_ID),
            });
            working = canonicalized;
            // Each pass only counts keys it changed from the current working store, so
            // once a key is canonicalized it is not counted again by later agent passes.
            totalLegacy += legacyKeys.length;
        }
        if (totalLegacy === 0) {
            continue;
        }
        const normalized = {};
        for (const [key, entry] of Object.entries(working)) {
            const ne = normalizeSessionEntry(entry);
            if (ne) {
                normalized[key] = ne;
            }
        }
        try {
            await (0, sessions_js_1.saveSessionStore)(storePath, normalized, { skipMaintenance: true });
            changes.push(`Canonicalized ${totalLegacy} orphaned session key(s) in ${storePath}`);
        }
        catch (err) {
            warnings.push(`Failed to write canonicalized store ${storePath}: ${String(err)}`);
        }
    }
    return { changes, warnings };
}
function resolveStorePathFromTemplate(template, agentId, env) {
    const expand = (s) => s.startsWith("~") ? (0, home_dir_js_1.expandHomePrefix)(s, { env: env ?? process.env, homedir: node_os_1.default.homedir }) : s;
    if (template.includes("{agentId}")) {
        return node_path_1.default.resolve(expand(template.replaceAll("{agentId}", agentId)));
    }
    return node_path_1.default.resolve(expand(template));
}
async function autoMigrateLegacyState(params) {
    if (autoMigrateChecked) {
        return { migrated: false, skipped: true, changes: [], warnings: [] };
    }
    autoMigrateChecked = true;
    const env = params.env ?? process.env;
    const stateDirResult = await autoMigrateLegacyStateDir({
        env,
        homedir: params.homedir,
        log: params.log,
    });
    // Canonicalize orphaned session keys regardless of whether legacy migration
    // is needed — the orphan-key bug (#29683) affects all installs with
    // non-default agent IDs or mainKey configuration.
    const orphanKeys = await migrateOrphanedSessionKeys({
        cfg: params.cfg,
        env,
    });
    const logMigrationResults = (changes, warnings) => {
        const logger = params.log ?? (0, subsystem_js_1.createSubsystemLogger)("state-migrations");
        if (changes.length > 0) {
            logger.info(`Auto-migrated legacy state:\n${changes.map((entry) => `- ${entry}`).join("\n")}`);
        }
        if (warnings.length > 0) {
            logger.warn(`Legacy state migration warnings:\n${warnings.map((entry) => `- ${entry}`).join("\n")}`);
        }
    };
    if (env.OPENCLAW_AGENT_DIR?.trim() || env.PI_CODING_AGENT_DIR?.trim()) {
        const changes = [...stateDirResult.changes, ...orphanKeys.changes];
        const warnings = [...stateDirResult.warnings, ...orphanKeys.warnings];
        logMigrationResults(changes, warnings);
        return {
            migrated: stateDirResult.migrated || orphanKeys.changes.length > 0,
            skipped: true,
            changes,
            warnings,
        };
    }
    const detected = await detectLegacyStateMigrations({
        cfg: params.cfg,
        env,
        homedir: params.homedir,
    });
    if (!detected.sessions.hasLegacy && !detected.agentDir.hasLegacy) {
        const changes = [...stateDirResult.changes, ...orphanKeys.changes];
        const warnings = [...stateDirResult.warnings, ...orphanKeys.warnings];
        logMigrationResults(changes, warnings);
        return {
            migrated: stateDirResult.migrated || orphanKeys.changes.length > 0,
            skipped: false,
            changes,
            warnings,
        };
    }
    const now = params.now ?? (() => Date.now());
    const sessions = await migrateLegacySessions(detected, now);
    const agentDir = await migrateLegacyAgentDir(detected, now);
    const changes = [
        ...stateDirResult.changes,
        ...orphanKeys.changes,
        ...sessions.changes,
        ...agentDir.changes,
    ];
    const warnings = [
        ...stateDirResult.warnings,
        ...orphanKeys.warnings,
        ...sessions.warnings,
        ...agentDir.warnings,
    ];
    logMigrationResults(changes, warnings);
    return {
        migrated: changes.length > 0,
        skipped: false,
        changes,
        warnings,
    };
}
