"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.applySecurityFixConfigMutations = applySecurityFixConfigMutations;
exports.collectSecurityPermissionTargets = collectSecurityPermissionTargets;
exports.fixSecurityFootguns = fixSecurityFootguns;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../agents/agent-scope.js");
const config_js_1 = require("../config/config.js");
const includes_scan_js_1 = require("../config/includes-scan.js");
const paths_js_1 = require("../config/paths.js");
const exec_js_1 = require("../process/exec.js");
const session_key_js_1 = require("../routing/session-key.js");
const windows_acl_js_1 = require("./windows-acl.js");
async function safeChmod(params) {
    try {
        const st = await promises_1.default.lstat(params.path);
        if (st.isSymbolicLink()) {
            return {
                kind: "chmod",
                path: params.path,
                mode: params.mode,
                ok: false,
                skipped: "symlink",
            };
        }
        if (params.require === "dir" && !st.isDirectory()) {
            return {
                kind: "chmod",
                path: params.path,
                mode: params.mode,
                ok: false,
                skipped: "not-a-directory",
            };
        }
        if (params.require === "file" && !st.isFile()) {
            return {
                kind: "chmod",
                path: params.path,
                mode: params.mode,
                ok: false,
                skipped: "not-a-file",
            };
        }
        const current = st.mode & 0o777;
        if (current === params.mode) {
            return {
                kind: "chmod",
                path: params.path,
                mode: params.mode,
                ok: false,
                skipped: "already",
            };
        }
        await promises_1.default.chmod(params.path, params.mode);
        return { kind: "chmod", path: params.path, mode: params.mode, ok: true };
    }
    catch (err) {
        const code = err.code;
        if (code === "ENOENT") {
            return {
                kind: "chmod",
                path: params.path,
                mode: params.mode,
                ok: false,
                skipped: "missing",
            };
        }
        return {
            kind: "chmod",
            path: params.path,
            mode: params.mode,
            ok: false,
            error: String(err),
        };
    }
}
async function safeAclReset(params) {
    const display = (0, windows_acl_js_1.formatIcaclsResetCommand)(params.path, {
        isDir: params.require === "dir",
        env: params.env,
    });
    try {
        const st = await promises_1.default.lstat(params.path);
        if (st.isSymbolicLink()) {
            return {
                kind: "icacls",
                path: params.path,
                command: display,
                ok: false,
                skipped: "symlink",
            };
        }
        if (params.require === "dir" && !st.isDirectory()) {
            return {
                kind: "icacls",
                path: params.path,
                command: display,
                ok: false,
                skipped: "not-a-directory",
            };
        }
        if (params.require === "file" && !st.isFile()) {
            return {
                kind: "icacls",
                path: params.path,
                command: display,
                ok: false,
                skipped: "not-a-file",
            };
        }
        const cmd = (0, windows_acl_js_1.createIcaclsResetCommand)(params.path, {
            isDir: st.isDirectory(),
            env: params.env,
        });
        if (!cmd) {
            return {
                kind: "icacls",
                path: params.path,
                command: display,
                ok: false,
                skipped: "missing-user",
            };
        }
        const exec = params.exec ?? exec_js_1.runExec;
        await exec(cmd.command, cmd.args);
        return { kind: "icacls", path: params.path, command: cmd.display, ok: true };
    }
    catch (err) {
        const code = err.code;
        if (code === "ENOENT") {
            return {
                kind: "icacls",
                path: params.path,
                command: display,
                ok: false,
                skipped: "missing",
            };
        }
        return {
            kind: "icacls",
            path: params.path,
            command: display,
            ok: false,
            error: String(err),
        };
    }
}
function setGroupPolicyAllowlist(params) {
    if (!params.cfg.channels) {
        return;
    }
    const section = params.cfg.channels[params.channel];
    if (!section || typeof section !== "object") {
        return;
    }
    const topPolicy = section.groupPolicy;
    if (topPolicy === "open") {
        section.groupPolicy = "allowlist";
        params.changes.push(`channels.${params.channel}.groupPolicy=open -> allowlist`);
    }
    const accounts = section.accounts;
    if (!accounts || typeof accounts !== "object") {
        return;
    }
    for (const [accountId, accountValue] of Object.entries(accounts)) {
        if (!accountId) {
            continue;
        }
        if (!accountValue || typeof accountValue !== "object") {
            continue;
        }
        const account = accountValue;
        if (account.groupPolicy === "open") {
            account.groupPolicy = "allowlist";
            params.changes.push(`channels.${params.channel}.accounts.${accountId}.groupPolicy=open -> allowlist`);
        }
    }
}
function applyConfigFixes(params) {
    const next = structuredClone(params.cfg ?? {});
    const changes = [];
    if (next.logging?.redactSensitive === "off") {
        next.logging = { ...next.logging, redactSensitive: "tools" };
        changes.push('logging.redactSensitive=off -> "tools"');
    }
    for (const channel of Object.keys(next.channels ?? {})) {
        setGroupPolicyAllowlist({ cfg: next, channel, changes });
    }
    return { cfg: next, changes };
}
async function applySecurityFixConfigMutations(params) {
    const fixed = applyConfigFixes({ cfg: params.cfg, env: params.env });
    const channelFixes = await collectChannelSecurityConfigFixMutation({
        cfg: fixed.cfg,
        env: params.env,
        channelPlugins: params.channelPlugins,
    });
    return {
        cfg: channelFixes.cfg,
        changes: [...fixed.changes, ...channelFixes.changes],
    };
}
async function collectChannelSecurityConfigFixMutation(params) {
    let nextCfg = params.cfg;
    const changes = [];
    const collectPlugins = async () => {
        if (params.channelPlugins) {
            return params.channelPlugins;
        }
        try {
            const pluginIds = Object.keys(params.cfg.channels ?? {}).filter(Boolean);
            if (pluginIds.length === 0) {
                return [];
            }
            const wanted = new Set(pluginIds);
            const { listBundledChannelPlugins } = await Promise.resolve().then(() => __importStar(require("../channels/plugins/bundled.js")));
            return listBundledChannelPlugins().filter((plugin) => wanted.has(plugin.id));
        }
        catch {
            return [];
        }
    };
    for (const plugin of await collectPlugins()) {
        const mutation = await plugin.security?.applyConfigFixes?.({
            cfg: nextCfg,
            env: params.env,
        });
        if (!mutation || mutation.changes.length === 0) {
            continue;
        }
        nextCfg = mutation.config;
        changes.push(...mutation.changes);
    }
    return { cfg: nextCfg, changes };
}
async function collectSecurityPermissionTargets(params) {
    const targets = [
        { path: params.stateDir, mode: 0o700, require: "dir" },
        { path: params.configPath, mode: 0o600, require: "file" },
        ...(params.includePaths ?? []).map((targetPath) => ({
            path: targetPath,
            mode: 0o600,
            require: "file",
        })),
    ];
    const credsDir = (0, paths_js_1.resolveOAuthDir)(params.env, params.stateDir);
    targets.push({ path: credsDir, mode: 0o700, require: "dir" });
    const credsEntries = await promises_1.default.readdir(credsDir, { withFileTypes: true }).catch(() => []);
    for (const entry of credsEntries) {
        if (!entry.isFile()) {
            continue;
        }
        if (!entry.name.endsWith(".json")) {
            continue;
        }
        const p = node_path_1.default.join(credsDir, entry.name);
        targets.push({ path: p, mode: 0o600, require: "file" });
    }
    const ids = new Set();
    ids.add((0, agent_scope_js_1.resolveDefaultAgentId)(params.cfg));
    const list = Array.isArray(params.cfg.agents?.list) ? params.cfg.agents.list : [];
    for (const agent of list ?? []) {
        if (!agent || typeof agent !== "object") {
            continue;
        }
        const id = typeof agent.id === "string" ? agent.id.trim() : "";
        if (id) {
            ids.add(id);
        }
    }
    for (const agentId of ids) {
        const normalizedAgentId = (0, session_key_js_1.normalizeAgentId)(agentId);
        const agentRoot = node_path_1.default.join(params.stateDir, "agents", normalizedAgentId);
        const agentDir = node_path_1.default.join(agentRoot, "agent");
        const sessionsDir = node_path_1.default.join(agentRoot, "sessions");
        targets.push({ path: agentRoot, mode: 0o700, require: "dir" });
        targets.push({ path: agentDir, mode: 0o700, require: "dir" });
        const authPath = node_path_1.default.join(agentDir, "auth-profiles.json");
        targets.push({ path: authPath, mode: 0o600, require: "file" });
        targets.push({ path: sessionsDir, mode: 0o700, require: "dir" });
        const storePath = node_path_1.default.join(sessionsDir, "sessions.json");
        targets.push({ path: storePath, mode: 0o600, require: "file" });
        // Fix permissions on session transcript files (*.jsonl)
        const sessionEntries = await promises_1.default.readdir(sessionsDir, { withFileTypes: true }).catch(() => []);
        for (const entry of sessionEntries) {
            if (!entry.isFile()) {
                continue;
            }
            if (!entry.name.endsWith(".jsonl")) {
                continue;
            }
            const p = node_path_1.default.join(sessionsDir, entry.name);
            targets.push({ path: p, mode: 0o600, require: "file" });
        }
    }
    return targets;
}
async function fixSecurityFootguns(opts) {
    const env = opts?.env ?? process.env;
    const platform = opts?.platform ?? process.platform;
    const exec = opts?.exec ?? exec_js_1.runExec;
    const isWindows = platform === "win32";
    const stateDir = opts?.stateDir ?? (0, paths_js_1.resolveStateDir)(env);
    const configPath = opts?.configPath ?? (0, paths_js_1.resolveConfigPath)(env, stateDir);
    const actions = [];
    const errors = [];
    const io = (0, config_js_1.createConfigIO)({ env, configPath });
    const snap = await io.readConfigFileSnapshot();
    if (!snap.valid) {
        errors.push(...snap.issues.map((i) => `${i.path}: ${i.message}`));
    }
    let configWritten = false;
    let changes = [];
    if (snap.valid) {
        const fixed = await applySecurityFixConfigMutations({
            cfg: snap.config,
            env,
            channelPlugins: opts?.channelPlugins,
        });
        changes = fixed.changes;
        if (changes.length > 0) {
            try {
                await io.writeConfigFile(fixed.cfg);
                configWritten = true;
            }
            catch (err) {
                errors.push(`writeConfigFile failed: ${String(err)}`);
            }
        }
    }
    const applyPerms = (params) => isWindows
        ? safeAclReset({ path: params.path, require: params.require, env, exec })
        : safeChmod({ path: params.path, mode: params.mode, require: params.require });
    let includePaths = [];
    if (snap.exists) {
        includePaths = await (0, includes_scan_js_1.collectIncludePathsRecursive)({
            configPath: snap.path,
            parsed: snap.parsed,
        }).catch(() => []);
    }
    const permissionTargets = await collectSecurityPermissionTargets({
        env,
        stateDir,
        configPath,
        cfg: snap.config ?? {},
        includePaths,
    }).catch((err) => {
        errors.push(`collectSecurityPermissionTargets failed: ${String(err)}`);
        return [];
    });
    for (const target of permissionTargets) {
        actions.push(await applyPerms(target));
    }
    return {
        ok: errors.length === 0,
        stateDir,
        configPath,
        configWritten,
        changes,
        actions,
        errors,
    };
}
