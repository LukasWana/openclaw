"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_MEMORY_ALT_FILENAME = exports.DEFAULT_MEMORY_FILENAME = exports.DEFAULT_BOOTSTRAP_FILENAME = exports.DEFAULT_HEARTBEAT_FILENAME = exports.DEFAULT_USER_FILENAME = exports.DEFAULT_IDENTITY_FILENAME = exports.DEFAULT_TOOLS_FILENAME = exports.DEFAULT_SOUL_FILENAME = exports.DEFAULT_AGENTS_FILENAME = exports.DEFAULT_AGENT_WORKSPACE_DIR = void 0;
exports.resolveDefaultAgentWorkspaceDir = resolveDefaultAgentWorkspaceDir;
exports.isWorkspaceSetupCompleted = isWorkspaceSetupCompleted;
exports.resolveWorkspaceBootstrapStatus = resolveWorkspaceBootstrapStatus;
exports.isWorkspaceBootstrapPending = isWorkspaceBootstrapPending;
exports.ensureAgentWorkspace = ensureAgentWorkspace;
exports.loadWorkspaceBootstrapFiles = loadWorkspaceBootstrapFiles;
exports.filterBootstrapFilesForSession = filterBootstrapFilesForSession;
exports.loadExtraBootstrapFiles = loadExtraBootstrapFiles;
exports.loadExtraBootstrapFilesWithDiagnostics = loadExtraBootstrapFilesWithDiagnostics;
const node_fs_1 = __importDefault(require("node:fs"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const home_dir_js_1 = require("../infra/home-dir.js");
const exec_js_1 = require("../process/exec.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const workspace_templates_js_1 = require("./workspace-templates.js");
function resolveDefaultAgentWorkspaceDir(env = process.env, homedir = node_os_1.default.homedir) {
    const home = (0, home_dir_js_1.resolveRequiredHomeDir)(env, homedir);
    const profile = env.OPENCLAW_PROFILE?.trim();
    if (profile && (0, string_coerce_js_1.normalizeOptionalLowercaseString)(profile) !== "default") {
        return node_path_1.default.join(home, ".openclaw", `workspace-${profile}`);
    }
    return node_path_1.default.join(home, ".openclaw", "workspace");
}
exports.DEFAULT_AGENT_WORKSPACE_DIR = resolveDefaultAgentWorkspaceDir();
exports.DEFAULT_AGENTS_FILENAME = "AGENTS.md";
exports.DEFAULT_SOUL_FILENAME = "SOUL.md";
exports.DEFAULT_TOOLS_FILENAME = "TOOLS.md";
exports.DEFAULT_IDENTITY_FILENAME = "IDENTITY.md";
exports.DEFAULT_USER_FILENAME = "USER.md";
exports.DEFAULT_HEARTBEAT_FILENAME = "HEARTBEAT.md";
exports.DEFAULT_BOOTSTRAP_FILENAME = "BOOTSTRAP.md";
exports.DEFAULT_MEMORY_FILENAME = "MEMORY.md";
exports.DEFAULT_MEMORY_ALT_FILENAME = "memory.md";
const WORKSPACE_STATE_DIRNAME = ".openclaw";
const WORKSPACE_STATE_FILENAME = "workspace-state.json";
const WORKSPACE_STATE_VERSION = 1;
const workspaceTemplateCache = new Map();
let gitAvailabilityPromise = null;
const MAX_WORKSPACE_BOOTSTRAP_FILE_BYTES = 2 * 1024 * 1024;
// File content cache keyed by stable file identity to avoid stale reads.
const workspaceFileCache = new Map();
function workspaceFileIdentity(stat, canonicalPath) {
    return `${canonicalPath}|${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeMs}`;
}
async function readWorkspaceFileWithGuards(params) {
    const opened = await (0, boundary_file_read_js_1.openBoundaryFile)({
        absolutePath: params.filePath,
        rootPath: params.workspaceDir,
        boundaryLabel: "workspace root",
        maxBytes: MAX_WORKSPACE_BOOTSTRAP_FILE_BYTES,
    });
    if (!opened.ok) {
        workspaceFileCache.delete(params.filePath);
        return opened;
    }
    const identity = workspaceFileIdentity(opened.stat, opened.path);
    const cached = workspaceFileCache.get(params.filePath);
    if (cached && cached.identity === identity) {
        node_fs_1.default.closeSync(opened.fd);
        return { ok: true, content: cached.content };
    }
    try {
        const content = node_fs_1.default.readFileSync(opened.fd, "utf-8");
        workspaceFileCache.set(params.filePath, { content, identity });
        return { ok: true, content };
    }
    catch (error) {
        workspaceFileCache.delete(params.filePath);
        return { ok: false, reason: "io", error };
    }
    finally {
        node_fs_1.default.closeSync(opened.fd);
    }
}
function stripFrontMatter(content) {
    if (!content.startsWith("---")) {
        return content;
    }
    const endIndex = content.indexOf("\n---", 3);
    if (endIndex === -1) {
        return content;
    }
    const start = endIndex + "\n---".length;
    let trimmed = content.slice(start);
    trimmed = trimmed.replace(/^\s+/, "");
    return trimmed;
}
async function loadTemplate(name) {
    const cached = workspaceTemplateCache.get(name);
    if (cached) {
        return cached;
    }
    const pending = (async () => {
        const templateDir = await (0, workspace_templates_js_1.resolveWorkspaceTemplateDir)();
        const templatePath = node_path_1.default.join(templateDir, name);
        try {
            const content = await promises_1.default.readFile(templatePath, "utf-8");
            return stripFrontMatter(content);
        }
        catch {
            throw new Error(`Missing workspace template: ${name} (${templatePath}). Ensure docs/reference/templates are packaged.`);
        }
    })();
    workspaceTemplateCache.set(name, pending);
    try {
        return await pending;
    }
    catch (error) {
        workspaceTemplateCache.delete(name);
        throw error;
    }
}
/** Set of recognized bootstrap filenames for runtime validation */
const VALID_BOOTSTRAP_NAMES = new Set([
    exports.DEFAULT_AGENTS_FILENAME,
    exports.DEFAULT_SOUL_FILENAME,
    exports.DEFAULT_TOOLS_FILENAME,
    exports.DEFAULT_IDENTITY_FILENAME,
    exports.DEFAULT_USER_FILENAME,
    exports.DEFAULT_HEARTBEAT_FILENAME,
    exports.DEFAULT_BOOTSTRAP_FILENAME,
    exports.DEFAULT_MEMORY_FILENAME,
    exports.DEFAULT_MEMORY_ALT_FILENAME,
]);
async function writeFileIfMissing(filePath, content) {
    try {
        await promises_1.default.writeFile(filePath, content, {
            encoding: "utf-8",
            flag: "wx",
        });
        return true;
    }
    catch (err) {
        const anyErr = err;
        if (anyErr.code !== "EEXIST") {
            throw err;
        }
        return false;
    }
}
async function fileExists(filePath) {
    try {
        await promises_1.default.access(filePath);
        return true;
    }
    catch {
        return false;
    }
}
function resolveWorkspaceStatePath(dir) {
    return node_path_1.default.join(dir, WORKSPACE_STATE_DIRNAME, WORKSPACE_STATE_FILENAME);
}
function parseWorkspaceSetupState(raw) {
    try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") {
            return null;
        }
        const legacyCompletedAt = (0, string_coerce_js_1.readStringValue)(parsed.onboardingCompletedAt);
        return {
            version: WORKSPACE_STATE_VERSION,
            bootstrapSeededAt: (0, string_coerce_js_1.readStringValue)(parsed.bootstrapSeededAt),
            setupCompletedAt: (0, string_coerce_js_1.readStringValue)(parsed.setupCompletedAt) ?? legacyCompletedAt,
        };
    }
    catch {
        return null;
    }
}
async function readWorkspaceSetupState(statePath) {
    try {
        const raw = await promises_1.default.readFile(statePath, "utf-8");
        const parsed = parseWorkspaceSetupState(raw);
        if (parsed &&
            raw.includes('"onboardingCompletedAt"') &&
            !raw.includes('"setupCompletedAt"') &&
            parsed.setupCompletedAt) {
            await writeWorkspaceSetupState(statePath, parsed);
        }
        return parsed ?? { version: WORKSPACE_STATE_VERSION };
    }
    catch (err) {
        const anyErr = err;
        if (anyErr.code !== "ENOENT") {
            throw err;
        }
        return {
            version: WORKSPACE_STATE_VERSION,
        };
    }
}
async function readWorkspaceSetupStateForDir(dir) {
    const statePath = resolveWorkspaceStatePath((0, utils_js_1.resolveUserPath)(dir));
    return await readWorkspaceSetupState(statePath);
}
async function isWorkspaceSetupCompleted(dir) {
    const state = await readWorkspaceSetupStateForDir(dir);
    return typeof state.setupCompletedAt === "string" && state.setupCompletedAt.trim().length > 0;
}
async function resolveWorkspaceBootstrapStatus(dir) {
    const resolvedDir = (0, utils_js_1.resolveUserPath)(dir);
    const state = await readWorkspaceSetupStateForDir(resolvedDir);
    if (typeof state.setupCompletedAt === "string" && state.setupCompletedAt.trim().length > 0) {
        return "complete";
    }
    const bootstrapExists = await fileExists(node_path_1.default.join(resolvedDir, exports.DEFAULT_BOOTSTRAP_FILENAME));
    return bootstrapExists ? "pending" : "complete";
}
async function isWorkspaceBootstrapPending(dir) {
    return (await resolveWorkspaceBootstrapStatus(dir)) === "pending";
}
async function writeWorkspaceSetupState(statePath, state) {
    await promises_1.default.mkdir(node_path_1.default.dirname(statePath), { recursive: true });
    const payload = `${JSON.stringify(state, null, 2)}\n`;
    const tmpPath = `${statePath}.tmp-${process.pid}-${Date.now().toString(36)}`;
    try {
        await promises_1.default.writeFile(tmpPath, payload, { encoding: "utf-8" });
        await promises_1.default.rename(tmpPath, statePath);
    }
    catch (err) {
        await promises_1.default.unlink(tmpPath).catch(() => { });
        throw err;
    }
}
async function hasGitRepo(dir) {
    try {
        await promises_1.default.stat(node_path_1.default.join(dir, ".git"));
        return true;
    }
    catch {
        return false;
    }
}
async function isGitAvailable() {
    if (gitAvailabilityPromise) {
        return gitAvailabilityPromise;
    }
    gitAvailabilityPromise = (async () => {
        try {
            const result = await (0, exec_js_1.runCommandWithTimeout)(["git", "--version"], { timeoutMs: 2000 });
            return result.code === 0;
        }
        catch {
            return false;
        }
    })();
    return gitAvailabilityPromise;
}
async function ensureGitRepo(dir, isBrandNewWorkspace) {
    if (!isBrandNewWorkspace) {
        return;
    }
    if (await hasGitRepo(dir)) {
        return;
    }
    if (!(await isGitAvailable())) {
        return;
    }
    try {
        await (0, exec_js_1.runCommandWithTimeout)(["git", "init"], { cwd: dir, timeoutMs: 10000 });
    }
    catch {
        // Ignore git init failures; workspace creation should still succeed.
    }
}
async function ensureAgentWorkspace(params) {
    const rawDir = params?.dir?.trim() ? params.dir.trim() : exports.DEFAULT_AGENT_WORKSPACE_DIR;
    const dir = (0, utils_js_1.resolveUserPath)(rawDir);
    await promises_1.default.mkdir(dir, { recursive: true });
    if (!params?.ensureBootstrapFiles) {
        return { dir };
    }
    const agentsPath = node_path_1.default.join(dir, exports.DEFAULT_AGENTS_FILENAME);
    const soulPath = node_path_1.default.join(dir, exports.DEFAULT_SOUL_FILENAME);
    const toolsPath = node_path_1.default.join(dir, exports.DEFAULT_TOOLS_FILENAME);
    const identityPath = node_path_1.default.join(dir, exports.DEFAULT_IDENTITY_FILENAME);
    const userPath = node_path_1.default.join(dir, exports.DEFAULT_USER_FILENAME);
    const heartbeatPath = node_path_1.default.join(dir, exports.DEFAULT_HEARTBEAT_FILENAME);
    const bootstrapPath = node_path_1.default.join(dir, exports.DEFAULT_BOOTSTRAP_FILENAME);
    const statePath = resolveWorkspaceStatePath(dir);
    const isBrandNewWorkspace = await (async () => {
        const templatePaths = [agentsPath, soulPath, toolsPath, identityPath, userPath, heartbeatPath];
        const userContentPaths = [
            node_path_1.default.join(dir, "memory"),
            node_path_1.default.join(dir, exports.DEFAULT_MEMORY_FILENAME),
            node_path_1.default.join(dir, ".git"),
        ];
        const paths = [...templatePaths, ...userContentPaths];
        const existing = await Promise.all(paths.map(async (p) => {
            try {
                await promises_1.default.access(p);
                return true;
            }
            catch {
                return false;
            }
        }));
        return existing.every((v) => !v);
    })();
    const agentsTemplate = await loadTemplate(exports.DEFAULT_AGENTS_FILENAME);
    const soulTemplate = await loadTemplate(exports.DEFAULT_SOUL_FILENAME);
    const toolsTemplate = await loadTemplate(exports.DEFAULT_TOOLS_FILENAME);
    const identityTemplate = await loadTemplate(exports.DEFAULT_IDENTITY_FILENAME);
    const userTemplate = await loadTemplate(exports.DEFAULT_USER_FILENAME);
    const heartbeatTemplate = await loadTemplate(exports.DEFAULT_HEARTBEAT_FILENAME);
    await writeFileIfMissing(agentsPath, agentsTemplate);
    await writeFileIfMissing(soulPath, soulTemplate);
    await writeFileIfMissing(toolsPath, toolsTemplate);
    const identityPathCreated = await writeFileIfMissing(identityPath, identityTemplate);
    await writeFileIfMissing(userPath, userTemplate);
    await writeFileIfMissing(heartbeatPath, heartbeatTemplate);
    let state = await readWorkspaceSetupState(statePath);
    let stateDirty = false;
    const markState = (next) => {
        state = { ...state, ...next };
        stateDirty = true;
    };
    const nowIso = () => new Date().toISOString();
    let bootstrapExists = await fileExists(bootstrapPath);
    if (!state.bootstrapSeededAt && bootstrapExists) {
        markState({ bootstrapSeededAt: nowIso() });
    }
    if (!state.setupCompletedAt && state.bootstrapSeededAt && !bootstrapExists) {
        markState({ setupCompletedAt: nowIso() });
    }
    if (!state.bootstrapSeededAt && !state.setupCompletedAt && !bootstrapExists) {
        // Legacy migration path: if USER/IDENTITY diverged from templates, or if user-content
        // indicators exist, treat setup as complete and avoid recreating BOOTSTRAP for
        // already-configured workspaces.
        const [identityContent, userContent] = await Promise.all([
            promises_1.default.readFile(identityPath, "utf-8"),
            promises_1.default.readFile(userPath, "utf-8"),
        ]);
        const hasUserContent = await (async () => {
            const indicators = [
                node_path_1.default.join(dir, "memory"),
                node_path_1.default.join(dir, exports.DEFAULT_MEMORY_FILENAME),
                node_path_1.default.join(dir, ".git"),
            ];
            for (const indicator of indicators) {
                try {
                    await promises_1.default.access(indicator);
                    return true;
                }
                catch {
                    // continue
                }
            }
            return false;
        })();
        const legacySetupCompleted = identityContent !== identityTemplate || userContent !== userTemplate || hasUserContent;
        if (legacySetupCompleted) {
            markState({ setupCompletedAt: nowIso() });
        }
        else {
            const bootstrapTemplate = await loadTemplate(exports.DEFAULT_BOOTSTRAP_FILENAME);
            const wroteBootstrap = await writeFileIfMissing(bootstrapPath, bootstrapTemplate);
            if (!wroteBootstrap) {
                bootstrapExists = await fileExists(bootstrapPath);
            }
            else {
                bootstrapExists = true;
            }
            if (bootstrapExists && !state.bootstrapSeededAt) {
                markState({ bootstrapSeededAt: nowIso() });
            }
        }
    }
    if (stateDirty) {
        await writeWorkspaceSetupState(statePath, state);
    }
    await ensureGitRepo(dir, isBrandNewWorkspace);
    return {
        dir,
        agentsPath,
        soulPath,
        toolsPath,
        identityPath,
        userPath,
        heartbeatPath,
        bootstrapPath,
        identityPathCreated,
    };
}
async function resolveMemoryBootstrapEntry(resolvedDir) {
    // Prefer MEMORY.md; fall back to memory.md only when absent.
    // Checking both and deduplicating via realpath is unreliable on case-insensitive
    // file systems mounted in Docker (e.g. macOS volumes), where both names pass
    // fs.access() but realpath does not normalise case through the mount layer,
    // causing the same content to be injected twice and wasting tokens.
    for (const name of [exports.DEFAULT_MEMORY_FILENAME, exports.DEFAULT_MEMORY_ALT_FILENAME]) {
        const filePath = node_path_1.default.join(resolvedDir, name);
        try {
            await promises_1.default.access(filePath);
            return { name, filePath };
        }
        catch {
            // try next candidate
        }
    }
    return null;
}
async function loadWorkspaceBootstrapFiles(dir) {
    const resolvedDir = (0, utils_js_1.resolveUserPath)(dir);
    const entries = [
        {
            name: exports.DEFAULT_AGENTS_FILENAME,
            filePath: node_path_1.default.join(resolvedDir, exports.DEFAULT_AGENTS_FILENAME),
        },
        {
            name: exports.DEFAULT_SOUL_FILENAME,
            filePath: node_path_1.default.join(resolvedDir, exports.DEFAULT_SOUL_FILENAME),
        },
        {
            name: exports.DEFAULT_TOOLS_FILENAME,
            filePath: node_path_1.default.join(resolvedDir, exports.DEFAULT_TOOLS_FILENAME),
        },
        {
            name: exports.DEFAULT_IDENTITY_FILENAME,
            filePath: node_path_1.default.join(resolvedDir, exports.DEFAULT_IDENTITY_FILENAME),
        },
        {
            name: exports.DEFAULT_USER_FILENAME,
            filePath: node_path_1.default.join(resolvedDir, exports.DEFAULT_USER_FILENAME),
        },
        {
            name: exports.DEFAULT_HEARTBEAT_FILENAME,
            filePath: node_path_1.default.join(resolvedDir, exports.DEFAULT_HEARTBEAT_FILENAME),
        },
        {
            name: exports.DEFAULT_BOOTSTRAP_FILENAME,
            filePath: node_path_1.default.join(resolvedDir, exports.DEFAULT_BOOTSTRAP_FILENAME),
        },
    ];
    const memoryEntry = await resolveMemoryBootstrapEntry(resolvedDir);
    if (memoryEntry) {
        entries.push(memoryEntry);
    }
    const result = [];
    for (const entry of entries) {
        const loaded = await readWorkspaceFileWithGuards({
            filePath: entry.filePath,
            workspaceDir: resolvedDir,
        });
        if (loaded.ok) {
            result.push({
                name: entry.name,
                path: entry.filePath,
                content: loaded.content,
                missing: false,
            });
        }
        else {
            result.push({ name: entry.name, path: entry.filePath, missing: true });
        }
    }
    return result;
}
const MINIMAL_BOOTSTRAP_ALLOWLIST = new Set([
    exports.DEFAULT_AGENTS_FILENAME,
    exports.DEFAULT_TOOLS_FILENAME,
    exports.DEFAULT_SOUL_FILENAME,
    exports.DEFAULT_IDENTITY_FILENAME,
    exports.DEFAULT_USER_FILENAME,
]);
function filterBootstrapFilesForSession(files, sessionKey) {
    if (!sessionKey || (!(0, session_key_js_1.isSubagentSessionKey)(sessionKey) && !(0, session_key_js_1.isCronSessionKey)(sessionKey))) {
        return files;
    }
    return files.filter((file) => MINIMAL_BOOTSTRAP_ALLOWLIST.has(file.name));
}
async function loadExtraBootstrapFiles(dir, extraPatterns) {
    const loaded = await loadExtraBootstrapFilesWithDiagnostics(dir, extraPatterns);
    return loaded.files;
}
async function loadExtraBootstrapFilesWithDiagnostics(dir, extraPatterns) {
    if (!extraPatterns.length) {
        return { files: [], diagnostics: [] };
    }
    const resolvedDir = (0, utils_js_1.resolveUserPath)(dir);
    // Resolve glob patterns into concrete file paths
    const resolvedPaths = new Set();
    for (const pattern of extraPatterns) {
        if (pattern.includes("*") || pattern.includes("?") || pattern.includes("{")) {
            try {
                const matches = promises_1.default.glob(pattern, { cwd: resolvedDir });
                for await (const m of matches) {
                    resolvedPaths.add(m);
                }
            }
            catch {
                // glob not available or pattern error — fall back to literal
                resolvedPaths.add(pattern);
            }
        }
        else {
            resolvedPaths.add(pattern);
        }
    }
    const files = [];
    const diagnostics = [];
    for (const relPath of resolvedPaths) {
        const filePath = node_path_1.default.resolve(resolvedDir, relPath);
        // Only load files whose basename is a recognized bootstrap filename
        const baseName = node_path_1.default.basename(relPath);
        if (!VALID_BOOTSTRAP_NAMES.has(baseName)) {
            diagnostics.push({
                path: filePath,
                reason: "invalid-bootstrap-filename",
                detail: `unsupported bootstrap basename: ${baseName}`,
            });
            continue;
        }
        const loaded = await readWorkspaceFileWithGuards({
            filePath,
            workspaceDir: resolvedDir,
        });
        if (loaded.ok) {
            files.push({
                name: baseName,
                path: filePath,
                content: loaded.content,
                missing: false,
            });
            continue;
        }
        const reason = loaded.reason === "path" ? "missing" : loaded.reason === "validation" ? "security" : "io";
        diagnostics.push({
            path: filePath,
            reason,
            detail: loaded.error instanceof Error
                ? loaded.error.message
                : typeof loaded.error === "string"
                    ? loaded.error
                    : reason,
        });
    }
    return { files, diagnostics };
}
