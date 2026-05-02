"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveClaudeCliProjectDirForWorkspace = resolveClaudeCliProjectDirForWorkspace;
exports.noteClaudeCliHealth = noteClaudeCliHealth;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../agents/agent-scope.js");
const constants_js_1 = require("../agents/auth-profiles/constants.js");
const paths_js_1 = require("../agents/auth-profiles/paths.js");
const store_js_1 = require("../agents/auth-profiles/store.js");
const cli_credentials_js_1 = require("../agents/cli-credentials.js");
const command_format_js_1 = require("../cli/command-format.js");
const executable_path_js_1 = require("../infra/executable-path.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const note_js_1 = require("../terminal/note.js");
const utils_js_1 = require("../utils.js");
const CLAUDE_CLI_PROVIDER = "claude-cli";
const CLAUDE_PROJECTS_DIRNAME = node_path_1.default.join(".claude", "projects");
const MAX_SANITIZED_PROJECT_LENGTH = 200;
function usesClaudeCliModelSelection(cfg) {
    const primary = (0, string_coerce_js_1.resolvePrimaryStringValue)(cfg.agents?.defaults?.model);
    if ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(primary)?.startsWith(`${CLAUDE_CLI_PROVIDER}/`)) {
        return true;
    }
    return Object.keys(cfg.agents?.defaults?.models ?? {}).some((key) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(key)?.startsWith(`${CLAUDE_CLI_PROVIDER}/`));
}
function hasClaudeCliConfigSignals(cfg) {
    if (usesClaudeCliModelSelection(cfg)) {
        return true;
    }
    const backendConfig = cfg.agents?.defaults?.cliBackends ?? {};
    if (Object.keys(backendConfig).some((key) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(key) === CLAUDE_CLI_PROVIDER)) {
        return true;
    }
    return Object.values(cfg.auth?.profiles ?? {}).some((profile) => profile?.provider === CLAUDE_CLI_PROVIDER);
}
function hasClaudeCliStoreSignals(store) {
    if (store.profiles[constants_js_1.CLAUDE_CLI_PROFILE_ID]) {
        return true;
    }
    return Object.values(store.profiles).some((profile) => profile?.provider === CLAUDE_CLI_PROVIDER);
}
function resolveClaudeCliCommand(cfg) {
    const configured = cfg.agents?.defaults?.cliBackends ?? {};
    for (const [key, entry] of Object.entries(configured)) {
        if ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(key) !== CLAUDE_CLI_PROVIDER) {
            continue;
        }
        const command = (0, string_coerce_js_1.normalizeOptionalString)(entry?.command);
        if (command) {
            return command;
        }
    }
    return "claude";
}
function simpleHash36(input) {
    let hash = 0;
    for (let index = 0; index < input.length; index += 1) {
        hash = (hash * 31 + input.charCodeAt(index)) >>> 0;
    }
    return hash.toString(36);
}
function sanitizeClaudeCliProjectKey(workspaceDir) {
    const sanitized = workspaceDir.replace(/[^a-zA-Z0-9]/g, "-");
    if (sanitized.length <= MAX_SANITIZED_PROJECT_LENGTH) {
        return sanitized;
    }
    return `${sanitized.slice(0, MAX_SANITIZED_PROJECT_LENGTH)}-${simpleHash36(workspaceDir)}`;
}
function canonicalizeWorkspaceDir(workspaceDir) {
    const resolved = node_path_1.default.resolve(workspaceDir).normalize("NFC");
    try {
        return node_fs_1.default.realpathSync.native(resolved).normalize("NFC");
    }
    catch {
        return resolved;
    }
}
function resolveClaudeCliProjectDirForWorkspace(params) {
    const homeDir = (0, string_coerce_js_1.normalizeOptionalString)(params.homeDir) || process.env.HOME || node_os_1.default.homedir();
    const canonicalWorkspaceDir = canonicalizeWorkspaceDir(params.workspaceDir);
    return node_path_1.default.join(homeDir, CLAUDE_PROJECTS_DIRNAME, sanitizeClaudeCliProjectKey(canonicalWorkspaceDir));
}
function probeDirectoryHealth(dirPath) {
    try {
        const stat = node_fs_1.default.statSync(dirPath);
        if (!stat.isDirectory()) {
            return "not_directory";
        }
    }
    catch {
        return "missing";
    }
    try {
        node_fs_1.default.accessSync(dirPath, node_fs_1.default.constants.R_OK);
    }
    catch {
        return "unreadable";
    }
    try {
        node_fs_1.default.accessSync(dirPath, node_fs_1.default.constants.W_OK);
    }
    catch {
        return "readonly";
    }
    return "present";
}
function formatCredentialLabel(credential) {
    if (credential.type === "oauth" || credential.type === "token") {
        return credential.type;
    }
    return "unknown";
}
function formatWorkspaceHealthLine(workspaceDir, health) {
    const display = (0, utils_js_1.shortenHomePath)(workspaceDir);
    if (health === "present") {
        return `- Workspace: ${display} (writable).`;
    }
    if (health === "missing") {
        return `- Workspace: ${display} (missing; OpenClaw will create it on first run).`;
    }
    if (health === "not_directory") {
        return `- Workspace: ${display} exists but is not a directory.`;
    }
    if (health === "unreadable") {
        return `- Workspace: ${display} is not readable by this user.`;
    }
    return `- Workspace: ${display} is not writable by this user.`;
}
function formatProjectDirHealthLine(projectDir, health) {
    const display = (0, utils_js_1.shortenHomePath)(projectDir);
    if (health === "present") {
        return `- Claude project dir: ${display} (present).`;
    }
    if (health === "missing") {
        return `- Claude project dir: ${display} (not created yet; it appears after the first Claude CLI turn in this workspace).`;
    }
    if (health === "not_directory") {
        return `- Claude project dir: ${display} exists but is not a directory.`;
    }
    if (health === "unreadable") {
        return `- Claude project dir: ${display} is not readable by this user.`;
    }
    return `- Claude project dir: ${display} is not writable by this user.`;
}
function noteClaudeCliHealth(cfg, deps) {
    const store = deps?.store ?? (0, store_js_1.ensureAuthProfileStore)(undefined, { allowKeychainPrompt: false });
    const readClaudeCliCredentials = deps?.readClaudeCliCredentials ??
        (() => (0, cli_credentials_js_1.readClaudeCliCredentialsCached)({ allowKeychainPrompt: false }));
    const credential = readClaudeCliCredentials();
    if (!hasClaudeCliConfigSignals(cfg) && !hasClaudeCliStoreSignals(store) && !credential) {
        return;
    }
    const env = deps?.env ?? process.env;
    const command = resolveClaudeCliCommand(cfg);
    const resolveCommandPath = deps?.resolveCommandPath ??
        ((rawCommand, nextEnv) => (0, executable_path_js_1.resolveExecutablePath)(rawCommand, { env: nextEnv }));
    const commandPath = resolveCommandPath(command, env);
    const workspaceDir = deps?.workspaceDir ?? (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const projectDir = resolveClaudeCliProjectDirForWorkspace({
        workspaceDir,
        homeDir: deps?.homeDir,
    });
    const workspaceHealth = probeDirectoryHealth(workspaceDir);
    const projectDirHealth = probeDirectoryHealth(projectDir);
    const authStorePath = (0, paths_js_1.resolveAuthStorePathForDisplay)();
    const storedProfile = store.profiles[constants_js_1.CLAUDE_CLI_PROFILE_ID];
    const lines = [];
    const fixHints = [];
    if (commandPath) {
        lines.push(`- Binary: ${(0, utils_js_1.shortenHomePath)(commandPath)}.`);
    }
    else {
        lines.push(`- Binary: command "${command}" was not found on PATH.`);
        fixHints.push("- Fix: install Claude CLI or set agents.defaults.cliBackends.claude-cli.command to the real binary path.");
    }
    if (credential) {
        lines.push(`- Headless Claude auth: OK (${formatCredentialLabel(credential)}).`);
    }
    else {
        lines.push("- Headless Claude auth: unavailable without interactive prompting.");
        fixHints.push(`- Fix: run ${(0, command_format_js_1.formatCliCommand)("claude auth login")}, then ${(0, command_format_js_1.formatCliCommand)("openclaw models auth login --provider anthropic --method cli --set-default")}.`);
    }
    if (!storedProfile) {
        lines.push(`- OpenClaw auth profile: missing (${constants_js_1.CLAUDE_CLI_PROFILE_ID}) in ${authStorePath}.`);
        fixHints.push(`- Fix: run ${(0, command_format_js_1.formatCliCommand)("openclaw models auth login --provider anthropic --method cli --set-default")}.`);
    }
    else if (storedProfile.provider !== CLAUDE_CLI_PROVIDER) {
        lines.push(`- OpenClaw auth profile: ${constants_js_1.CLAUDE_CLI_PROFILE_ID} is wired to provider "${storedProfile.provider}" instead of "${CLAUDE_CLI_PROVIDER}".`);
        fixHints.push(`- Fix: rerun ${(0, command_format_js_1.formatCliCommand)("openclaw models auth login --provider anthropic --method cli --set-default")} to rewrite the profile cleanly.`);
    }
    else {
        lines.push(`- OpenClaw auth profile: ${constants_js_1.CLAUDE_CLI_PROFILE_ID} (provider ${CLAUDE_CLI_PROVIDER}).`);
    }
    lines.push(formatWorkspaceHealthLine(workspaceDir, workspaceHealth));
    if (workspaceHealth === "readonly" ||
        workspaceHealth === "unreadable" ||
        workspaceHealth === "not_directory") {
        fixHints.push("- Fix: make the workspace a readable, writable directory for the gateway user.");
    }
    lines.push(formatProjectDirHealthLine(projectDir, projectDirHealth));
    if (projectDirHealth === "unreadable" || projectDirHealth === "not_directory") {
        fixHints.push("- Fix: make the Claude project dir readable, or remove the broken path and let Claude recreate it.");
    }
    if (fixHints.length > 0) {
        lines.push(...fixHints);
    }
    (deps?.noteFn ?? note_js_1.note)(lines.join("\n"), "Claude CLI");
}
