"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.agentsHandlers = exports.__testing = void 0;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const identity_file_js_1 = require("../../agents/identity-file.js");
const identity_js_1 = require("../../agents/identity.js");
const workspace_js_1 = require("../../agents/workspace.js");
const agents_config_js_1 = require("../../commands/agents.config.js");
const config_js_1 = require("../../config/config.js");
const paths_js_1 = require("../../config/sessions/paths.js");
const file_identity_js_1 = require("../../infra/file-identity.js");
const fs_safe_js_1 = require("../../infra/fs-safe.js");
const browser_maintenance_js_1 = require("../../plugin-sdk/browser-maintenance.js");
const session_key_js_1 = require("../../routing/session-key.js");
const utils_js_1 = require("../../utils.js");
const index_js_1 = require("../protocol/index.js");
const session_utils_js_1 = require("../session-utils.js");
const BOOTSTRAP_FILE_NAMES = [
    workspace_js_1.DEFAULT_AGENTS_FILENAME,
    workspace_js_1.DEFAULT_SOUL_FILENAME,
    workspace_js_1.DEFAULT_TOOLS_FILENAME,
    workspace_js_1.DEFAULT_IDENTITY_FILENAME,
    workspace_js_1.DEFAULT_USER_FILENAME,
    workspace_js_1.DEFAULT_HEARTBEAT_FILENAME,
    workspace_js_1.DEFAULT_BOOTSTRAP_FILENAME,
];
const BOOTSTRAP_FILE_NAMES_POST_ONBOARDING = BOOTSTRAP_FILE_NAMES.filter((name) => name !== workspace_js_1.DEFAULT_BOOTSTRAP_FILENAME);
const agentsHandlerDeps = {
    isWorkspaceSetupCompleted: workspace_js_1.isWorkspaceSetupCompleted,
    openFileWithinRoot: fs_safe_js_1.openFileWithinRoot,
    readFileWithinRoot: fs_safe_js_1.readFileWithinRoot,
    writeFileWithinRoot: fs_safe_js_1.writeFileWithinRoot,
};
exports.__testing = {
    setDepsForTests(overrides) {
        Object.assign(agentsHandlerDeps, overrides);
    },
    resetDepsForTests() {
        agentsHandlerDeps.isWorkspaceSetupCompleted = workspace_js_1.isWorkspaceSetupCompleted;
        agentsHandlerDeps.openFileWithinRoot = fs_safe_js_1.openFileWithinRoot;
        agentsHandlerDeps.readFileWithinRoot = fs_safe_js_1.readFileWithinRoot;
        agentsHandlerDeps.writeFileWithinRoot = fs_safe_js_1.writeFileWithinRoot;
    },
};
const MEMORY_FILE_NAMES = [workspace_js_1.DEFAULT_MEMORY_FILENAME, workspace_js_1.DEFAULT_MEMORY_ALT_FILENAME];
const ALLOWED_FILE_NAMES = new Set([...BOOTSTRAP_FILE_NAMES, ...MEMORY_FILE_NAMES]);
function resolveAgentWorkspaceFileOrRespondError(params, respond) {
    const cfg = (0, config_js_1.loadConfig)();
    const rawAgentId = params.agentId;
    const agentId = resolveAgentIdOrError(typeof rawAgentId === "string" || typeof rawAgentId === "number" ? String(rawAgentId) : "", cfg);
    if (!agentId) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "unknown agent id"));
        return null;
    }
    const rawName = params.name;
    const name = (typeof rawName === "string" || typeof rawName === "number" ? String(rawName) : "").trim();
    if (!ALLOWED_FILE_NAMES.has(name)) {
        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `unsupported file "${name}"`));
        return null;
    }
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId);
    return { cfg, agentId, workspaceDir, name };
}
function isPathInsideDirectory(rootDir, candidatePath) {
    const relative = node_path_1.default.relative(rootDir, candidatePath);
    return relative === "" || (!relative.startsWith("..") && !node_path_1.default.isAbsolute(relative));
}
async function statWorkspaceFileSafely(workspaceDir, name) {
    try {
        const workspaceReal = await promises_1.default.realpath(workspaceDir);
        const candidatePath = node_path_1.default.resolve(workspaceReal, name);
        if (!isPathInsideDirectory(workspaceReal, candidatePath)) {
            return null;
        }
        const pathStat = await promises_1.default.lstat(candidatePath);
        if (!pathStat.isFile() || pathStat.nlink > 1) {
            return null;
        }
        const realPath = await promises_1.default.realpath(candidatePath);
        if (!isPathInsideDirectory(workspaceReal, realPath)) {
            return null;
        }
        const realStat = await promises_1.default.stat(realPath);
        if (!realStat.isFile() || realStat.nlink > 1 || !(0, file_identity_js_1.sameFileIdentity)(pathStat, realStat)) {
            return null;
        }
        return {
            size: realStat.size,
            updatedAtMs: Math.floor(realStat.mtimeMs),
        };
    }
    catch {
        return null;
    }
}
async function listAgentFiles(workspaceDir, options) {
    const files = [];
    const bootstrapFileNames = options?.hideBootstrap
        ? BOOTSTRAP_FILE_NAMES_POST_ONBOARDING
        : BOOTSTRAP_FILE_NAMES;
    for (const name of bootstrapFileNames) {
        const filePath = node_path_1.default.join(workspaceDir, name);
        const meta = await statWorkspaceFileSafely(workspaceDir, name);
        if (meta) {
            files.push({
                name,
                path: filePath,
                missing: false,
                size: meta.size,
                updatedAtMs: meta.updatedAtMs,
            });
        }
        else {
            files.push({ name, path: filePath, missing: true });
        }
    }
    const primaryMeta = await statWorkspaceFileSafely(workspaceDir, workspace_js_1.DEFAULT_MEMORY_FILENAME);
    if (primaryMeta) {
        files.push({
            name: workspace_js_1.DEFAULT_MEMORY_FILENAME,
            path: node_path_1.default.join(workspaceDir, workspace_js_1.DEFAULT_MEMORY_FILENAME),
            missing: false,
            size: primaryMeta.size,
            updatedAtMs: primaryMeta.updatedAtMs,
        });
    }
    else {
        const altMeta = await statWorkspaceFileSafely(workspaceDir, workspace_js_1.DEFAULT_MEMORY_ALT_FILENAME);
        if (altMeta) {
            files.push({
                name: workspace_js_1.DEFAULT_MEMORY_ALT_FILENAME,
                path: node_path_1.default.join(workspaceDir, workspace_js_1.DEFAULT_MEMORY_ALT_FILENAME),
                missing: false,
                size: altMeta.size,
                updatedAtMs: altMeta.updatedAtMs,
            });
        }
        else {
            files.push({
                name: workspace_js_1.DEFAULT_MEMORY_FILENAME,
                path: node_path_1.default.join(workspaceDir, workspace_js_1.DEFAULT_MEMORY_FILENAME),
                missing: true,
            });
        }
    }
    return files;
}
function resolveAgentIdOrError(agentIdRaw, cfg) {
    const agentId = (0, session_key_js_1.normalizeAgentId)(agentIdRaw);
    const allowed = new Set((0, agent_scope_js_1.listAgentIds)(cfg));
    if (!allowed.has(agentId)) {
        return null;
    }
    return agentId;
}
function sanitizeIdentityLine(value) {
    return value.replace(/\s+/g, " ").trim();
}
function resolveOptionalStringParam(value) {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
function respondInvalidMethodParams(respond, method, errors) {
    respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid ${method} params: ${(0, index_js_1.formatValidationErrors)(errors)}`));
}
function isConfiguredAgent(cfg, agentId) {
    return (0, agents_config_js_1.findAgentEntryIndex)((0, agents_config_js_1.listAgentEntries)(cfg), agentId) >= 0;
}
function respondAgentNotFound(respond, agentId) {
    respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `agent "${agentId}" not found`));
}
async function moveToTrashBestEffort(pathname) {
    if (!pathname) {
        return;
    }
    try {
        await promises_1.default.access(pathname);
    }
    catch {
        return;
    }
    try {
        await (0, browser_maintenance_js_1.movePathToTrash)(pathname);
    }
    catch {
        // Best-effort: path may already be gone or trash unavailable.
    }
}
function respondWorkspaceFileUnsafe(respond, name) {
    respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `unsafe workspace file "${name}"`));
}
function respondWorkspaceFileMissing(params) {
    params.respond(true, {
        agentId: params.agentId,
        workspace: params.workspaceDir,
        file: { name: params.name, path: params.filePath, missing: true },
    }, undefined);
}
async function writeWorkspaceFileOrRespond(params) {
    await promises_1.default.mkdir(params.workspaceDir, { recursive: true });
    try {
        await agentsHandlerDeps.writeFileWithinRoot({
            rootDir: params.workspaceDir,
            relativePath: params.name,
            data: params.content,
            encoding: "utf8",
        });
    }
    catch (err) {
        if (err instanceof fs_safe_js_1.SafeOpenError) {
            respondWorkspaceFileUnsafe(params.respond, params.name);
            return false;
        }
        throw err;
    }
    return true;
}
function normalizeIdentityForFile(identity) {
    if (!identity) {
        return undefined;
    }
    const resolved = {
        name: identity.name?.trim() || undefined,
        theme: identity.theme?.trim() || undefined,
        emoji: identity.emoji?.trim() || undefined,
        avatar: identity.avatar?.trim() || undefined,
    };
    if (!resolved.name && !resolved.theme && !resolved.emoji && !resolved.avatar) {
        return undefined;
    }
    return resolved;
}
async function readWorkspaceFileContent(workspaceDir, name) {
    try {
        const safeRead = await agentsHandlerDeps.readFileWithinRoot({
            rootDir: workspaceDir,
            relativePath: name,
            rejectHardlinks: true,
            nonBlockingRead: true,
        });
        return safeRead.buffer.toString("utf-8");
    }
    catch (err) {
        if (err instanceof fs_safe_js_1.SafeOpenError && err.code === "not-found") {
            return undefined;
        }
        throw err;
    }
}
async function buildIdentityMarkdownForWrite(params) {
    let baseContent;
    if (params.preferFallbackWorkspaceContent && params.fallbackWorkspaceDir) {
        baseContent = await readWorkspaceFileContent(params.fallbackWorkspaceDir, workspace_js_1.DEFAULT_IDENTITY_FILENAME);
        if (baseContent === undefined) {
            baseContent = await readWorkspaceFileContent(params.workspaceDir, workspace_js_1.DEFAULT_IDENTITY_FILENAME);
        }
    }
    else {
        baseContent = await readWorkspaceFileContent(params.workspaceDir, workspace_js_1.DEFAULT_IDENTITY_FILENAME);
        if (baseContent === undefined && params.fallbackWorkspaceDir) {
            baseContent = await readWorkspaceFileContent(params.fallbackWorkspaceDir, workspace_js_1.DEFAULT_IDENTITY_FILENAME);
        }
    }
    return (0, identity_file_js_1.mergeIdentityMarkdownContent)(baseContent, params.identity);
}
async function buildIdentityMarkdownOrRespondUnsafe(params) {
    try {
        return await buildIdentityMarkdownForWrite(params);
    }
    catch (err) {
        if (err instanceof fs_safe_js_1.SafeOpenError) {
            respondWorkspaceFileUnsafe(params.respond, workspace_js_1.DEFAULT_IDENTITY_FILENAME);
            return null;
        }
        throw err;
    }
}
exports.agentsHandlers = {
    "agents.list": ({ params, respond }) => {
        if (!(0, index_js_1.validateAgentsListParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid agents.list params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateAgentsListParams.errors)}`));
            return;
        }
        const cfg = (0, config_js_1.loadConfig)();
        const result = (0, session_utils_js_1.listAgentsForGateway)(cfg);
        respond(true, result, undefined);
    },
    "agents.create": async ({ params, respond }) => {
        if (!(0, index_js_1.validateAgentsCreateParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid agents.create params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateAgentsCreateParams.errors)}`));
            return;
        }
        const cfg = (0, config_js_1.loadConfig)();
        const rawName = params.name.trim();
        const agentId = (0, session_key_js_1.normalizeAgentId)(rawName);
        if (agentId === session_key_js_1.DEFAULT_AGENT_ID) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `"${session_key_js_1.DEFAULT_AGENT_ID}" is reserved`));
            return;
        }
        if ((0, agents_config_js_1.findAgentEntryIndex)((0, agents_config_js_1.listAgentEntries)(cfg), agentId) >= 0) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `agent "${agentId}" already exists`));
            return;
        }
        const workspaceDir = (0, utils_js_1.resolveUserPath)(params.workspace.trim());
        const safeName = sanitizeIdentityLine(rawName);
        const model = resolveOptionalStringParam(params.model);
        const emoji = resolveOptionalStringParam(params.emoji);
        const avatar = resolveOptionalStringParam(params.avatar);
        const identity = {
            name: safeName,
            ...(emoji ? { emoji: sanitizeIdentityLine(emoji) } : {}),
            ...(avatar ? { avatar: sanitizeIdentityLine(avatar) } : {}),
        };
        // Resolve agentDir against the config we're about to persist (vs the pre-write config),
        // so subsequent resolutions can't disagree about the agent's directory.
        let nextConfig = (0, agents_config_js_1.applyAgentConfig)(cfg, {
            agentId,
            name: safeName,
            workspace: workspaceDir,
            model,
            identity,
        });
        const agentDir = (0, agent_scope_js_1.resolveAgentDir)(nextConfig, agentId);
        nextConfig = (0, agents_config_js_1.applyAgentConfig)(nextConfig, { agentId, agentDir });
        // Ensure workspace & transcripts exist BEFORE writing config so a failure
        // here does not leave a broken config entry behind.
        const skipBootstrap = Boolean(nextConfig.agents?.defaults?.skipBootstrap);
        await (0, workspace_js_1.ensureAgentWorkspace)({ dir: workspaceDir, ensureBootstrapFiles: !skipBootstrap });
        await promises_1.default.mkdir((0, paths_js_1.resolveSessionTranscriptsDirForAgent)(agentId), { recursive: true });
        const persistedIdentity = normalizeIdentityForFile((0, identity_js_1.resolveAgentIdentity)(nextConfig, agentId));
        if (persistedIdentity) {
            const identityContent = await buildIdentityMarkdownOrRespondUnsafe({
                respond,
                workspaceDir,
                identity: persistedIdentity,
            });
            if (identityContent === null) {
                return;
            }
            if (!(await writeWorkspaceFileOrRespond({
                respond,
                workspaceDir,
                name: workspace_js_1.DEFAULT_IDENTITY_FILENAME,
                content: identityContent,
            }))) {
                return;
            }
        }
        await (0, config_js_1.writeConfigFile)(nextConfig);
        respond(true, { ok: true, agentId, name: safeName, workspace: workspaceDir, model }, undefined);
    },
    "agents.update": async ({ params, respond }) => {
        if (!(0, index_js_1.validateAgentsUpdateParams)(params)) {
            respondInvalidMethodParams(respond, "agents.update", index_js_1.validateAgentsUpdateParams.errors);
            return;
        }
        const cfg = (0, config_js_1.loadConfig)();
        const agentId = (0, session_key_js_1.normalizeAgentId)(params.agentId);
        if (!isConfiguredAgent(cfg, agentId)) {
            respondAgentNotFound(respond, agentId);
            return;
        }
        const workspaceDir = typeof params.workspace === "string" && params.workspace.trim()
            ? (0, utils_js_1.resolveUserPath)(params.workspace.trim())
            : undefined;
        const model = resolveOptionalStringParam(params.model);
        const emoji = resolveOptionalStringParam(params.emoji);
        const avatar = resolveOptionalStringParam(params.avatar);
        const safeName = typeof params.name === "string" && params.name.trim()
            ? sanitizeIdentityLine(params.name.trim())
            : undefined;
        const hasIdentityFields = Boolean(safeName || emoji || avatar);
        const identity = hasIdentityFields
            ? {
                ...(safeName ? { name: safeName } : {}),
                ...(emoji ? { emoji: sanitizeIdentityLine(emoji) } : {}),
                ...(avatar ? { avatar: sanitizeIdentityLine(avatar) } : {}),
            }
            : undefined;
        const nextConfig = (0, agents_config_js_1.applyAgentConfig)(cfg, {
            agentId,
            ...(safeName ? { name: safeName } : {}),
            ...(workspaceDir ? { workspace: workspaceDir } : {}),
            ...(model ? { model } : {}),
            ...(identity ? { identity } : {}),
        });
        let ensuredWorkspace;
        if (workspaceDir) {
            const skipBootstrap = Boolean(nextConfig.agents?.defaults?.skipBootstrap);
            ensuredWorkspace = await (0, workspace_js_1.ensureAgentWorkspace)({
                dir: workspaceDir,
                ensureBootstrapFiles: !skipBootstrap,
            });
        }
        const persistedIdentity = normalizeIdentityForFile((0, identity_js_1.resolveAgentIdentity)(nextConfig, agentId));
        if (persistedIdentity && (workspaceDir || hasIdentityFields)) {
            const identityWorkspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(nextConfig, agentId);
            const previousWorkspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId);
            const fallbackWorkspaceDir = workspaceDir && identityWorkspaceDir !== previousWorkspaceDir
                ? previousWorkspaceDir
                : undefined;
            const identityContent = await buildIdentityMarkdownOrRespondUnsafe({
                respond,
                workspaceDir: identityWorkspaceDir,
                identity: persistedIdentity,
                fallbackWorkspaceDir,
                preferFallbackWorkspaceContent: Boolean(fallbackWorkspaceDir) && ensuredWorkspace?.identityPathCreated === true,
            });
            if (identityContent === null) {
                return;
            }
            if (!(await writeWorkspaceFileOrRespond({
                respond,
                workspaceDir: identityWorkspaceDir,
                name: workspace_js_1.DEFAULT_IDENTITY_FILENAME,
                content: identityContent,
            }))) {
                return;
            }
        }
        await (0, config_js_1.writeConfigFile)(nextConfig);
        respond(true, { ok: true, agentId }, undefined);
    },
    "agents.delete": async ({ params, respond }) => {
        if (!(0, index_js_1.validateAgentsDeleteParams)(params)) {
            respondInvalidMethodParams(respond, "agents.delete", index_js_1.validateAgentsDeleteParams.errors);
            return;
        }
        const cfg = (0, config_js_1.loadConfig)();
        const agentId = (0, session_key_js_1.normalizeAgentId)(params.agentId);
        if (agentId === session_key_js_1.DEFAULT_AGENT_ID) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `"${session_key_js_1.DEFAULT_AGENT_ID}" cannot be deleted`));
            return;
        }
        if (!isConfiguredAgent(cfg, agentId)) {
            respondAgentNotFound(respond, agentId);
            return;
        }
        const deleteFiles = typeof params.deleteFiles === "boolean" ? params.deleteFiles : true;
        const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId);
        const agentDir = (0, agent_scope_js_1.resolveAgentDir)(cfg, agentId);
        const sessionsDir = (0, paths_js_1.resolveSessionTranscriptsDirForAgent)(agentId);
        const result = (0, agents_config_js_1.pruneAgentConfig)(cfg, agentId);
        await (0, config_js_1.writeConfigFile)(result.config);
        if (deleteFiles) {
            await Promise.all([
                moveToTrashBestEffort(workspaceDir),
                moveToTrashBestEffort(agentDir),
                moveToTrashBestEffort(sessionsDir),
            ]);
        }
        respond(true, { ok: true, agentId, removedBindings: result.removedBindings }, undefined);
    },
    "agents.files.list": async ({ params, respond }) => {
        if (!(0, index_js_1.validateAgentsFilesListParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid agents.files.list params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateAgentsFilesListParams.errors)}`));
            return;
        }
        const cfg = (0, config_js_1.loadConfig)();
        const agentId = resolveAgentIdOrError(params.agentId, cfg);
        if (!agentId) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "unknown agent id"));
            return;
        }
        const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId);
        let hideBootstrap = false;
        try {
            hideBootstrap = await agentsHandlerDeps.isWorkspaceSetupCompleted(workspaceDir);
        }
        catch {
            // Fall back to showing BOOTSTRAP if workspace state cannot be read.
        }
        const files = await listAgentFiles(workspaceDir, { hideBootstrap });
        respond(true, { agentId, workspace: workspaceDir, files }, undefined);
    },
    "agents.files.get": async ({ params, respond }) => {
        if (!(0, index_js_1.validateAgentsFilesGetParams)(params)) {
            respondInvalidMethodParams(respond, "agents.files.get", index_js_1.validateAgentsFilesGetParams.errors);
            return;
        }
        const resolved = resolveAgentWorkspaceFileOrRespondError(params, respond);
        if (!resolved) {
            return;
        }
        const { agentId, workspaceDir, name } = resolved;
        const filePath = node_path_1.default.join(workspaceDir, name);
        let safeRead;
        try {
            safeRead = await agentsHandlerDeps.readFileWithinRoot({
                rootDir: workspaceDir,
                relativePath: name,
                rejectHardlinks: true,
                nonBlockingRead: true,
            });
        }
        catch (err) {
            if (err instanceof fs_safe_js_1.SafeOpenError && err.code === "not-found") {
                respondWorkspaceFileMissing({ respond, agentId, workspaceDir, name, filePath });
                return;
            }
            if (err instanceof fs_safe_js_1.SafeOpenError) {
                respondWorkspaceFileUnsafe(respond, name);
                return;
            }
            throw err;
        }
        respond(true, {
            agentId,
            workspace: workspaceDir,
            file: {
                name,
                path: filePath,
                missing: false,
                size: safeRead.stat.size,
                updatedAtMs: Math.floor(safeRead.stat.mtimeMs),
                content: safeRead.buffer.toString("utf-8"),
            },
        }, undefined);
    },
    "agents.files.set": async ({ params, respond }) => {
        if (!(0, index_js_1.validateAgentsFilesSetParams)(params)) {
            respondInvalidMethodParams(respond, "agents.files.set", index_js_1.validateAgentsFilesSetParams.errors);
            return;
        }
        const resolved = resolveAgentWorkspaceFileOrRespondError(params, respond);
        if (!resolved) {
            return;
        }
        const { agentId, workspaceDir, name } = resolved;
        await promises_1.default.mkdir(workspaceDir, { recursive: true });
        const filePath = node_path_1.default.join(workspaceDir, name);
        const content = params.content;
        try {
            await agentsHandlerDeps.writeFileWithinRoot({
                rootDir: workspaceDir,
                relativePath: name,
                data: content,
                encoding: "utf8",
            });
        }
        catch (err) {
            if (!(err instanceof fs_safe_js_1.SafeOpenError)) {
                throw err;
            }
            respondWorkspaceFileUnsafe(respond, name);
            return;
        }
        const meta = await statWorkspaceFileSafely(workspaceDir, name);
        respond(true, {
            ok: true,
            agentId,
            workspace: workspaceDir,
            file: {
                name,
                path: filePath,
                missing: false,
                size: meta?.size,
                updatedAtMs: meta?.updatedAtMs,
                content,
            },
        }, undefined);
    },
};
