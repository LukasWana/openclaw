"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.agentsSetIdentityCommand = agentsSetIdentityCommand;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../agents/agent-scope.js");
const identity_file_js_1 = require("../agents/identity-file.js");
const workspace_js_1 = require("../agents/workspace.js");
const config_js_1 = require("../config/config.js");
const logging_js_1 = require("../config/logging.js");
const session_key_js_1 = require("../routing/session-key.js");
const runtime_js_1 = require("../runtime.js");
const runtime_js_2 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const agents_command_shared_js_1 = require("./agents.command-shared.js");
const agents_config_js_1 = require("./agents.config.js");
const normalizeWorkspacePath = (input) => node_path_1.default.resolve((0, utils_js_1.resolveUserPath)(input));
async function loadIdentityFromFile(filePath) {
    try {
        const content = await promises_1.default.readFile(filePath, "utf-8");
        const parsed = (0, identity_file_js_1.parseIdentityMarkdown)(content);
        if (!(0, identity_file_js_1.identityHasValues)(parsed)) {
            return null;
        }
        return parsed;
    }
    catch {
        return null;
    }
}
function resolveAgentIdByWorkspace(cfg, workspaceDir) {
    const list = (0, agents_config_js_1.listAgentEntries)(cfg);
    const ids = list.length > 0
        ? list.map((entry) => (0, session_key_js_1.normalizeAgentId)(entry.id))
        : [(0, agent_scope_js_1.resolveDefaultAgentId)(cfg)];
    const normalizedTarget = normalizeWorkspacePath(workspaceDir);
    return ids.filter((id) => normalizeWorkspacePath((0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, id)) === normalizedTarget);
}
async function agentsSetIdentityCommand(opts, runtime = runtime_js_2.defaultRuntime) {
    const configSnapshot = await (0, agents_command_shared_js_1.requireValidConfigFileSnapshot)(runtime);
    if (!configSnapshot) {
        return;
    }
    const cfg = configSnapshot.sourceConfig ?? configSnapshot.config;
    const baseHash = configSnapshot.hash;
    const agentRaw = (0, string_coerce_js_1.normalizeOptionalString)(opts.agent);
    const nameRaw = (0, string_coerce_js_1.normalizeOptionalString)(opts.name);
    const emojiRaw = (0, string_coerce_js_1.normalizeOptionalString)(opts.emoji);
    const themeRaw = (0, string_coerce_js_1.normalizeOptionalString)(opts.theme);
    const avatarRaw = (0, string_coerce_js_1.normalizeOptionalString)(opts.avatar);
    const hasExplicitIdentity = Boolean(nameRaw || emojiRaw || themeRaw || avatarRaw);
    const identityFileRaw = (0, string_coerce_js_1.normalizeOptionalString)(opts.identityFile);
    const workspaceRaw = (0, string_coerce_js_1.normalizeOptionalString)(opts.workspace);
    const wantsIdentityFile = Boolean(opts.fromIdentity || identityFileRaw || !hasExplicitIdentity);
    let identityFilePath;
    let workspaceDir;
    if (identityFileRaw) {
        identityFilePath = normalizeWorkspacePath(identityFileRaw);
        workspaceDir = node_path_1.default.dirname(identityFilePath);
    }
    else if (workspaceRaw) {
        workspaceDir = normalizeWorkspacePath(workspaceRaw);
    }
    else if (wantsIdentityFile || !agentRaw) {
        workspaceDir = node_path_1.default.resolve(process.cwd());
    }
    let agentId = agentRaw ? (0, session_key_js_1.normalizeAgentId)(agentRaw) : undefined;
    if (!agentId) {
        if (!workspaceDir) {
            runtime.error("Select an agent with --agent or provide a workspace via --workspace.");
            runtime.exit(1);
            return;
        }
        const matches = resolveAgentIdByWorkspace(cfg, workspaceDir);
        if (matches.length === 0) {
            runtime.error(`No agent workspace matches ${(0, utils_js_1.shortenHomePath)(workspaceDir)}. Pass --agent to target a specific agent.`);
            runtime.exit(1);
            return;
        }
        if (matches.length > 1) {
            runtime.error(`Multiple agents match ${(0, utils_js_1.shortenHomePath)(workspaceDir)}: ${matches.join(", ")}. Pass --agent to choose one.`);
            runtime.exit(1);
            return;
        }
        agentId = matches[0];
    }
    let identityFromFile = null;
    if (wantsIdentityFile) {
        if (identityFilePath) {
            identityFromFile = await loadIdentityFromFile(identityFilePath);
        }
        else if (workspaceDir) {
            identityFromFile = (0, agents_config_js_1.loadAgentIdentity)(workspaceDir);
        }
        if (!identityFromFile) {
            const targetPath = identityFilePath ??
                (workspaceDir ? node_path_1.default.join(workspaceDir, workspace_js_1.DEFAULT_IDENTITY_FILENAME) : "IDENTITY.md");
            runtime.error(`No identity data found in ${(0, utils_js_1.shortenHomePath)(targetPath)}.`);
            runtime.exit(1);
            return;
        }
    }
    const fileTheme = identityFromFile?.theme ?? identityFromFile?.creature ?? identityFromFile?.vibe ?? undefined;
    const incomingIdentity = {
        ...(nameRaw || identityFromFile?.name ? { name: nameRaw ?? identityFromFile?.name } : {}),
        ...(emojiRaw || identityFromFile?.emoji ? { emoji: emojiRaw ?? identityFromFile?.emoji } : {}),
        ...(themeRaw || fileTheme ? { theme: themeRaw ?? fileTheme } : {}),
        ...(avatarRaw || identityFromFile?.avatar
            ? { avatar: avatarRaw ?? identityFromFile?.avatar }
            : {}),
    };
    if (!incomingIdentity.name &&
        !incomingIdentity.emoji &&
        !incomingIdentity.theme &&
        !incomingIdentity.avatar) {
        runtime.error("No identity fields provided. Use --name/--emoji/--theme/--avatar or --from-identity.");
        runtime.exit(1);
        return;
    }
    const list = (0, agents_config_js_1.listAgentEntries)(cfg);
    const index = (0, agents_config_js_1.findAgentEntryIndex)(list, agentId);
    const base = index >= 0 ? list[index] : { id: agentId };
    const nextIdentity = {
        ...base.identity,
        ...incomingIdentity,
    };
    const nextEntry = {
        ...base,
        identity: nextIdentity,
    };
    const nextList = [...list];
    if (index >= 0) {
        nextList[index] = nextEntry;
    }
    else {
        const defaultId = (0, session_key_js_1.normalizeAgentId)((0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
        if (nextList.length === 0 && agentId !== defaultId) {
            nextList.push({ id: defaultId });
        }
        nextList.push(nextEntry);
    }
    const nextConfig = {
        ...cfg,
        agents: {
            ...cfg.agents,
            list: nextList,
        },
    };
    await (0, config_js_1.replaceConfigFile)({
        nextConfig,
        ...(baseHash !== undefined ? { baseHash } : {}),
    });
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, {
            agentId,
            identity: nextIdentity,
            workspace: workspaceDir ?? null,
            identityFile: identityFilePath ?? null,
        });
        return;
    }
    (0, logging_js_1.logConfigUpdated)(runtime);
    runtime.log(`Agent: ${agentId}`);
    if (nextIdentity.name) {
        runtime.log(`Name: ${nextIdentity.name}`);
    }
    if (nextIdentity.theme) {
        runtime.log(`Theme: ${nextIdentity.theme}`);
    }
    if (nextIdentity.emoji) {
        runtime.log(`Emoji: ${nextIdentity.emoji}`);
    }
    if (nextIdentity.avatar) {
        runtime.log(`Avatar: ${nextIdentity.avatar}`);
    }
    if (workspaceDir) {
        runtime.log(`Workspace: ${(0, utils_js_1.shortenHomePath)(workspaceDir)}`);
    }
}
