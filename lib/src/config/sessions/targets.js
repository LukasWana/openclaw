"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAllAgentSessionStoreTargetsSync = resolveAllAgentSessionStoreTargetsSync;
exports.resolveAllAgentSessionStoreTargets = resolveAllAgentSessionStoreTargets;
exports.resolveSessionStoreTargets = resolveSessionStoreTargets;
const node_fs_1 = __importDefault(require("node:fs"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const session_dirs_js_1 = require("../../agents/session-dirs.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const paths_js_1 = require("../paths.js");
const paths_js_2 = require("./paths.js");
const NON_FATAL_DISCOVERY_ERROR_CODES = new Set([
    "EACCES",
    "ELOOP",
    "ENOENT",
    "ENOTDIR",
    "EPERM",
    "ESTALE",
]);
function dedupeTargetsByStorePath(targets) {
    const deduped = new Map();
    for (const target of targets) {
        if (!deduped.has(target.storePath)) {
            deduped.set(target.storePath, target);
        }
    }
    return [...deduped.values()];
}
function shouldSkipDiscoveryError(err) {
    const code = err?.code;
    return typeof code === "string" && NON_FATAL_DISCOVERY_ERROR_CODES.has(code);
}
function isWithinRoot(realPath, realRoot) {
    return realPath === realRoot || realPath.startsWith(`${realRoot}${node_path_1.default.sep}`);
}
function shouldSkipDiscoveredAgentDirName(dirName, agentId) {
    // Avoid collapsing arbitrary directory names like "###" into the default main agent.
    // Human-friendly names like "Retired Agent" are still allowed because they normalize to
    // a non-default stable id and preserve the intended retired-store discovery behavior.
    return (agentId === session_key_js_1.DEFAULT_AGENT_ID && (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(dirName) !== session_key_js_1.DEFAULT_AGENT_ID);
}
function resolveValidatedDiscoveredStorePathSync(params) {
    const storePath = node_path_1.default.join(params.sessionsDir, "sessions.json");
    try {
        const stat = node_fs_1.default.lstatSync(storePath);
        if (stat.isSymbolicLink() || !stat.isFile()) {
            return undefined;
        }
        const realStorePath = node_fs_1.default.realpathSync.native(storePath);
        const realAgentsRoot = params.realAgentsRoot ?? node_fs_1.default.realpathSync.native(params.agentsRoot);
        return isWithinRoot(realStorePath, realAgentsRoot) ? realStorePath : undefined;
    }
    catch (err) {
        if (shouldSkipDiscoveryError(err)) {
            return undefined;
        }
        throw err;
    }
}
async function resolveValidatedDiscoveredStorePath(params) {
    const storePath = node_path_1.default.join(params.sessionsDir, "sessions.json");
    try {
        const stat = await promises_1.default.lstat(storePath);
        if (stat.isSymbolicLink() || !stat.isFile()) {
            return undefined;
        }
        const realStorePath = await promises_1.default.realpath(storePath);
        const realAgentsRoot = params.realAgentsRoot ?? (await promises_1.default.realpath(params.agentsRoot));
        return isWithinRoot(realStorePath, realAgentsRoot) ? realStorePath : undefined;
    }
    catch (err) {
        if (shouldSkipDiscoveryError(err)) {
            return undefined;
        }
        throw err;
    }
}
function resolveSessionStoreDiscoveryState(cfg, env) {
    const configuredTargets = resolveSessionStoreTargets(cfg, { allAgents: true }, { env });
    const agentsRoots = new Set();
    for (const target of configuredTargets) {
        const agentsDir = (0, paths_js_2.resolveAgentsDirFromSessionStorePath)(target.storePath);
        if (agentsDir) {
            agentsRoots.add(agentsDir);
        }
    }
    agentsRoots.add(node_path_1.default.join((0, paths_js_1.resolveStateDir)(env), "agents"));
    return {
        configuredTargets,
        agentsRoots: [...agentsRoots],
    };
}
function toDiscoveredSessionStoreTarget(sessionsDir, storePath) {
    const dirName = node_path_1.default.basename(node_path_1.default.dirname(sessionsDir));
    const agentId = (0, session_key_js_1.normalizeAgentId)(dirName);
    if (shouldSkipDiscoveredAgentDirName(dirName, agentId)) {
        return undefined;
    }
    return {
        agentId,
        // Keep the actual on-disk store path so retired/manual agent dirs remain discoverable
        // even if their directory name no longer round-trips through normalizeAgentId().
        storePath,
    };
}
function resolveAllAgentSessionStoreTargetsSync(cfg, params = {}) {
    const env = params.env ?? process.env;
    const { configuredTargets, agentsRoots } = resolveSessionStoreDiscoveryState(cfg, env);
    const realAgentsRoots = new Map();
    const getRealAgentsRoot = (agentsRoot) => {
        const cached = realAgentsRoots.get(agentsRoot);
        if (cached !== undefined) {
            return cached;
        }
        try {
            const realAgentsRoot = node_fs_1.default.realpathSync.native(agentsRoot);
            realAgentsRoots.set(agentsRoot, realAgentsRoot);
            return realAgentsRoot;
        }
        catch (err) {
            if (shouldSkipDiscoveryError(err)) {
                return undefined;
            }
            throw err;
        }
    };
    const validatedConfiguredTargets = configuredTargets.flatMap((target) => {
        const agentsRoot = (0, paths_js_2.resolveAgentsDirFromSessionStorePath)(target.storePath);
        if (!agentsRoot) {
            return [target];
        }
        const realAgentsRoot = getRealAgentsRoot(agentsRoot);
        if (!realAgentsRoot) {
            return [];
        }
        const validatedStorePath = resolveValidatedDiscoveredStorePathSync({
            sessionsDir: node_path_1.default.dirname(target.storePath),
            agentsRoot,
            realAgentsRoot,
        });
        return validatedStorePath ? [{ ...target, storePath: validatedStorePath }] : [];
    });
    const discoveredTargets = agentsRoots.flatMap((agentsDir) => {
        try {
            const realAgentsRoot = getRealAgentsRoot(agentsDir);
            if (!realAgentsRoot) {
                return [];
            }
            return (0, session_dirs_js_1.resolveAgentSessionDirsFromAgentsDirSync)(agentsDir).flatMap((sessionsDir) => {
                const validatedStorePath = resolveValidatedDiscoveredStorePathSync({
                    sessionsDir,
                    agentsRoot: agentsDir,
                    realAgentsRoot,
                });
                const target = validatedStorePath
                    ? toDiscoveredSessionStoreTarget(sessionsDir, validatedStorePath)
                    : undefined;
                return target ? [target] : [];
            });
        }
        catch (err) {
            if (shouldSkipDiscoveryError(err)) {
                return [];
            }
            throw err;
        }
    });
    return dedupeTargetsByStorePath([...validatedConfiguredTargets, ...discoveredTargets]);
}
async function resolveAllAgentSessionStoreTargets(cfg, params = {}) {
    const env = params.env ?? process.env;
    const { configuredTargets, agentsRoots } = resolveSessionStoreDiscoveryState(cfg, env);
    const realAgentsRoots = new Map();
    const getRealAgentsRoot = async (agentsRoot) => {
        const cached = realAgentsRoots.get(agentsRoot);
        if (cached !== undefined) {
            return cached;
        }
        try {
            const realAgentsRoot = await promises_1.default.realpath(agentsRoot);
            realAgentsRoots.set(agentsRoot, realAgentsRoot);
            return realAgentsRoot;
        }
        catch (err) {
            if (shouldSkipDiscoveryError(err)) {
                return undefined;
            }
            throw err;
        }
    };
    const validatedConfiguredTargets = (await Promise.all(configuredTargets.map(async (target) => {
        const agentsRoot = (0, paths_js_2.resolveAgentsDirFromSessionStorePath)(target.storePath);
        if (!agentsRoot) {
            return target;
        }
        const realAgentsRoot = await getRealAgentsRoot(agentsRoot);
        if (!realAgentsRoot) {
            return undefined;
        }
        const validatedStorePath = await resolveValidatedDiscoveredStorePath({
            sessionsDir: node_path_1.default.dirname(target.storePath),
            agentsRoot,
            realAgentsRoot,
        });
        return validatedStorePath ? { ...target, storePath: validatedStorePath } : undefined;
    }))).filter((target) => Boolean(target));
    const discoveredTargets = (await Promise.all(agentsRoots.map(async (agentsDir) => {
        try {
            const realAgentsRoot = await getRealAgentsRoot(agentsDir);
            if (!realAgentsRoot) {
                return [];
            }
            const sessionsDirs = await (0, session_dirs_js_1.resolveAgentSessionDirsFromAgentsDir)(agentsDir);
            return (await Promise.all(sessionsDirs.map(async (sessionsDir) => {
                const validatedStorePath = await resolveValidatedDiscoveredStorePath({
                    sessionsDir,
                    agentsRoot: agentsDir,
                    realAgentsRoot,
                });
                return validatedStorePath
                    ? toDiscoveredSessionStoreTarget(sessionsDir, validatedStorePath)
                    : undefined;
            }))).filter((target) => Boolean(target));
        }
        catch (err) {
            if (shouldSkipDiscoveryError(err)) {
                return [];
            }
            throw err;
        }
    }))).flat();
    return dedupeTargetsByStorePath([...validatedConfiguredTargets, ...discoveredTargets]);
}
function resolveSessionStoreTargets(cfg, opts, params = {}) {
    const env = params.env ?? process.env;
    const defaultAgentId = (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    const hasAgent = Boolean(opts.agent?.trim());
    const allAgents = opts.allAgents === true;
    if (hasAgent && allAgents) {
        throw new Error("--agent and --all-agents cannot be used together");
    }
    if (opts.store && (hasAgent || allAgents)) {
        throw new Error("--store cannot be combined with --agent or --all-agents");
    }
    if (opts.store) {
        return [
            {
                agentId: defaultAgentId,
                storePath: (0, paths_js_2.resolveStorePath)(opts.store, { agentId: defaultAgentId, env }),
            },
        ];
    }
    if (allAgents) {
        const targets = (0, agent_scope_js_1.listAgentIds)(cfg).map((agentId) => ({
            agentId,
            storePath: (0, paths_js_2.resolveStorePath)(cfg.session?.store, { agentId, env }),
        }));
        return dedupeTargetsByStorePath(targets);
    }
    if (hasAgent) {
        const knownAgents = (0, agent_scope_js_1.listAgentIds)(cfg);
        const requested = (0, session_key_js_1.normalizeAgentId)(opts.agent ?? "");
        if (!knownAgents.includes(requested)) {
            throw new Error(`Unknown agent id "${opts.agent}". Use "openclaw agents list" to see configured agents.`);
        }
        return [
            {
                agentId: requested,
                storePath: (0, paths_js_2.resolveStorePath)(cfg.session?.store, { agentId: requested, env }),
            },
        ];
    }
    return [
        {
            agentId: defaultAgentId,
            storePath: (0, paths_js_2.resolveStorePath)(cfg.session?.store, { agentId: defaultAgentId, env }),
        },
    ];
}
