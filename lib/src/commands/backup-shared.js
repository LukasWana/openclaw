"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildBackupArchiveRoot = buildBackupArchiveRoot;
exports.buildBackupArchiveBasename = buildBackupArchiveBasename;
exports.encodeAbsolutePathForBackupArchive = encodeAbsolutePathForBackupArchive;
exports.buildBackupArchivePath = buildBackupArchivePath;
exports.resolveBackupPlanFromPaths = resolveBackupPlanFromPaths;
exports.resolveBackupPlanFromDisk = resolveBackupPlanFromDisk;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const config_js_1 = require("../config/config.js");
const artifacts_js_1 = require("../config/sessions/artifacts.js");
const utils_js_1 = require("../utils.js");
const cleanup_utils_js_1 = require("./cleanup-utils.js");
function backupAssetPriority(kind) {
    switch (kind) {
        case "state":
            return 0;
        case "config":
            return 1;
        case "credentials":
            return 2;
        case "workspace":
            return 3;
    }
    throw new Error("Unsupported backup asset kind");
}
function buildBackupArchiveRoot(nowMs = Date.now()) {
    return `${(0, artifacts_js_1.formatSessionArchiveTimestamp)(nowMs)}-openclaw-backup`;
}
function buildBackupArchiveBasename(nowMs = Date.now()) {
    return `${buildBackupArchiveRoot(nowMs)}.tar.gz`;
}
function encodeAbsolutePathForBackupArchive(sourcePath) {
    const normalized = sourcePath.replaceAll("\\", "/");
    const windowsMatch = normalized.match(/^([A-Za-z]):\/(.*)$/);
    if (windowsMatch) {
        const drive = windowsMatch[1]?.toUpperCase() ?? "UNKNOWN";
        const rest = windowsMatch[2] ?? "";
        return node_path_1.default.posix.join("windows", drive, rest);
    }
    if (normalized.startsWith("/")) {
        return node_path_1.default.posix.join("posix", normalized.slice(1));
    }
    return node_path_1.default.posix.join("relative", normalized);
}
function buildBackupArchivePath(archiveRoot, sourcePath) {
    return node_path_1.default.posix.join(archiveRoot, "payload", encodeAbsolutePathForBackupArchive(sourcePath));
}
async function resolveBackupPlanFromPaths(params) {
    const includeWorkspace = params.includeWorkspace ?? true;
    const onlyConfig = params.onlyConfig ?? false;
    const stateDir = params.stateDir;
    const configPath = params.configPath;
    const oauthDir = params.oauthDir;
    const archiveRoot = buildBackupArchiveRoot(params.nowMs);
    const workspaceDirs = includeWorkspace ? (params.workspaceDirs ?? []) : [];
    const configInsideState = params.configInsideState ?? false;
    const oauthInsideState = params.oauthInsideState ?? false;
    if (onlyConfig) {
        const resolvedConfigPath = node_path_1.default.resolve(configPath);
        if (!(await (0, utils_js_1.pathExists)(resolvedConfigPath))) {
            return {
                stateDir,
                configPath,
                oauthDir,
                workspaceDirs: [],
                included: [],
                skipped: [
                    {
                        kind: "config",
                        sourcePath: resolvedConfigPath,
                        displayPath: (0, utils_js_1.shortenHomePath)(resolvedConfigPath),
                        reason: "missing",
                    },
                ],
            };
        }
        const canonicalConfigPath = await canonicalizeExistingPath(resolvedConfigPath);
        return {
            stateDir,
            configPath,
            oauthDir,
            workspaceDirs: [],
            included: [
                {
                    kind: "config",
                    sourcePath: canonicalConfigPath,
                    displayPath: (0, utils_js_1.shortenHomePath)(canonicalConfigPath),
                    archivePath: buildBackupArchivePath(archiveRoot, canonicalConfigPath),
                },
            ],
            skipped: [],
        };
    }
    const rawCandidates = [
        { kind: "state", sourcePath: node_path_1.default.resolve(stateDir) },
        ...(configInsideState
            ? []
            : [{ kind: "config", sourcePath: node_path_1.default.resolve(configPath) }]),
        ...(oauthInsideState
            ? []
            : [{ kind: "credentials", sourcePath: node_path_1.default.resolve(oauthDir) }]),
        ...workspaceDirs.map((workspaceDir) => ({
            kind: "workspace",
            sourcePath: node_path_1.default.resolve(workspaceDir),
        })),
    ];
    const candidates = await Promise.all(rawCandidates.map(async (candidate) => {
        const exists = await (0, utils_js_1.pathExists)(candidate.sourcePath);
        return {
            ...candidate,
            exists,
            canonicalPath: exists
                ? await canonicalizeExistingPath(candidate.sourcePath)
                : node_path_1.default.resolve(candidate.sourcePath),
        };
    }));
    const uniqueCandidates = [];
    const seenCanonicalPaths = new Set();
    for (const candidate of [...candidates].toSorted(compareCandidates)) {
        if (seenCanonicalPaths.has(candidate.canonicalPath)) {
            continue;
        }
        seenCanonicalPaths.add(candidate.canonicalPath);
        uniqueCandidates.push(candidate);
    }
    const included = [];
    const skipped = [];
    for (const candidate of uniqueCandidates) {
        if (!candidate.exists) {
            skipped.push({
                kind: candidate.kind,
                sourcePath: candidate.sourcePath,
                displayPath: (0, utils_js_1.shortenHomePath)(candidate.sourcePath),
                reason: "missing",
            });
            continue;
        }
        const coveredBy = included.find((asset) => (0, cleanup_utils_js_1.isPathWithin)(candidate.canonicalPath, asset.sourcePath));
        if (coveredBy) {
            skipped.push({
                kind: candidate.kind,
                sourcePath: candidate.canonicalPath,
                displayPath: (0, utils_js_1.shortenHomePath)(candidate.canonicalPath),
                reason: "covered",
                coveredBy: coveredBy.displayPath,
            });
            continue;
        }
        included.push({
            kind: candidate.kind,
            sourcePath: candidate.canonicalPath,
            displayPath: (0, utils_js_1.shortenHomePath)(candidate.canonicalPath),
            archivePath: buildBackupArchivePath(archiveRoot, candidate.canonicalPath),
        });
    }
    return {
        stateDir,
        configPath,
        oauthDir,
        workspaceDirs: workspaceDirs.map((entry) => node_path_1.default.resolve(entry)),
        included,
        skipped,
    };
}
function compareCandidates(left, right) {
    const depthDelta = left.canonicalPath.length - right.canonicalPath.length;
    if (depthDelta !== 0) {
        return depthDelta;
    }
    const priorityDelta = backupAssetPriority(left.kind) - backupAssetPriority(right.kind);
    if (priorityDelta !== 0) {
        return priorityDelta;
    }
    return left.canonicalPath.localeCompare(right.canonicalPath);
}
async function canonicalizeExistingPath(targetPath) {
    try {
        return await promises_1.default.realpath(targetPath);
    }
    catch {
        return node_path_1.default.resolve(targetPath);
    }
}
async function resolveBackupPlanFromDisk(params = {}) {
    const includeWorkspace = params.includeWorkspace ?? true;
    const onlyConfig = params.onlyConfig ?? false;
    const stateDir = (0, config_js_1.resolveStateDir)();
    const configPath = (0, config_js_1.resolveConfigPath)();
    const oauthDir = (0, config_js_1.resolveOAuthDir)();
    const configSnapshot = await (0, config_js_1.readConfigFileSnapshot)();
    if (includeWorkspace && configSnapshot.exists && !configSnapshot.valid) {
        throw new Error(`Config invalid at ${(0, utils_js_1.shortenHomePath)(configSnapshot.path)}. OpenClaw cannot reliably discover custom workspaces for backup. Fix the config or rerun with --no-include-workspace for a partial backup.`);
    }
    const cleanupPlan = (0, cleanup_utils_js_1.buildCleanupPlan)({
        cfg: configSnapshot.config,
        stateDir,
        configPath,
        oauthDir,
    });
    return await resolveBackupPlanFromPaths({
        stateDir,
        configPath,
        oauthDir,
        workspaceDirs: includeWorkspace ? cleanupPlan.workspaceDirs : [],
        includeWorkspace,
        onlyConfig,
        configInsideState: cleanupPlan.configInsideState,
        oauthInsideState: cleanupPlan.oauthInsideState,
        nowMs: params.nowMs,
    });
}
