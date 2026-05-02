"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSandboxDockerUser = resolveSandboxDockerUser;
exports.resolveSandboxContext = resolveSandboxContext;
exports.ensureSandboxWorkspaceForSession = ensureSandboxWorkspaceForSession;
const promises_1 = __importDefault(require("node:fs/promises"));
const config_js_1 = require("../../config/config.js");
const skills_remote_js_1 = require("../../infra/skills-remote.js");
const browser_control_auth_js_1 = require("../../plugin-sdk/browser-control-auth.js");
const browser_profiles_js_1 = require("../../plugin-sdk/browser-profiles.js");
const runtime_js_1 = require("../../runtime.js");
const utils_js_1 = require("../../utils.js");
const exec_defaults_js_1 = require("../exec-defaults.js");
const skills_js_1 = require("../skills.js");
const workspace_js_1 = require("../workspace.js");
const backend_js_1 = require("./backend.js");
const browser_js_1 = require("./browser.js");
const config_js_2 = require("./config.js");
const fs_bridge_js_1 = require("./fs-bridge.js");
const prune_js_1 = require("./prune.js");
const registry_js_1 = require("./registry.js");
const runtime_status_js_1 = require("./runtime-status.js");
const shared_js_1 = require("./shared.js");
const workspace_js_2 = require("./workspace.js");
async function ensureSandboxWorkspaceLayout(params) {
    const { cfg, rawSessionKey } = params;
    const agentWorkspaceDir = (0, utils_js_1.resolveUserPath)(params.workspaceDir?.trim() || workspace_js_1.DEFAULT_AGENT_WORKSPACE_DIR);
    const workspaceRoot = (0, utils_js_1.resolveUserPath)(cfg.workspaceRoot);
    const scopeKey = (0, shared_js_1.resolveSandboxScopeKey)(cfg.scope, rawSessionKey);
    const sandboxWorkspaceDir = cfg.scope === "shared" ? workspaceRoot : (0, shared_js_1.resolveSandboxWorkspaceDir)(workspaceRoot, scopeKey);
    const workspaceDir = cfg.workspaceAccess === "rw" ? agentWorkspaceDir : sandboxWorkspaceDir;
    if (workspaceDir === sandboxWorkspaceDir) {
        await (0, workspace_js_2.ensureSandboxWorkspace)(sandboxWorkspaceDir, agentWorkspaceDir, params.config?.agents?.defaults?.skipBootstrap);
        if (cfg.workspaceAccess !== "rw") {
            try {
                await (0, skills_js_1.syncSkillsToWorkspace)({
                    sourceWorkspaceDir: agentWorkspaceDir,
                    targetWorkspaceDir: sandboxWorkspaceDir,
                    config: params.config,
                    agentId: params.agentId,
                    eligibility: {
                        remote: (0, skills_remote_js_1.getRemoteSkillEligibility)({
                            advertiseExecNode: (0, exec_defaults_js_1.canExecRequestNode)({
                                cfg: params.config,
                                sessionKey: rawSessionKey,
                                agentId: params.agentId,
                            }),
                        }),
                    },
                });
            }
            catch (error) {
                const message = error instanceof Error ? error.message : JSON.stringify(error);
                runtime_js_1.defaultRuntime.error?.(`Sandbox skill sync failed: ${message}`);
            }
        }
    }
    else {
        await promises_1.default.mkdir(workspaceDir, { recursive: true });
    }
    return { agentWorkspaceDir, scopeKey, sandboxWorkspaceDir, workspaceDir };
}
async function resolveSandboxDockerUser(params) {
    const configuredUser = params.docker.user?.trim();
    if (configuredUser) {
        return params.docker;
    }
    const stat = params.stat ?? ((workspaceDir) => promises_1.default.stat(workspaceDir));
    try {
        const workspaceStat = await stat(params.workspaceDir);
        const uid = Number.isInteger(workspaceStat.uid) ? workspaceStat.uid : null;
        const gid = Number.isInteger(workspaceStat.gid) ? workspaceStat.gid : null;
        if (uid === null || gid === null || uid < 0 || gid < 0) {
            return params.docker;
        }
        return { ...params.docker, user: `${uid}:${gid}` };
    }
    catch {
        return params.docker;
    }
}
function resolveSandboxSession(params) {
    const rawSessionKey = params.sessionKey?.trim();
    if (!rawSessionKey) {
        return null;
    }
    const runtime = (0, runtime_status_js_1.resolveSandboxRuntimeStatus)({
        cfg: params.config,
        sessionKey: rawSessionKey,
    });
    if (!runtime.sandboxed) {
        return null;
    }
    const cfg = (0, config_js_2.resolveSandboxConfigForAgent)(params.config, runtime.agentId);
    return { rawSessionKey, runtime, cfg };
}
async function resolveSandboxContext(params) {
    const resolved = resolveSandboxSession(params);
    if (!resolved) {
        return null;
    }
    const { rawSessionKey, cfg, runtime } = resolved;
    await (0, prune_js_1.maybePruneSandboxes)(cfg);
    const { agentWorkspaceDir, scopeKey, workspaceDir } = await ensureSandboxWorkspaceLayout({
        cfg,
        agentId: runtime.agentId,
        rawSessionKey,
        config: params.config,
        workspaceDir: params.workspaceDir,
    });
    const docker = await resolveSandboxDockerUser({
        docker: cfg.docker,
        workspaceDir,
    });
    const resolvedCfg = docker === cfg.docker ? cfg : { ...cfg, docker };
    const backendFactory = (0, backend_js_1.requireSandboxBackendFactory)(resolvedCfg.backend);
    const backend = await backendFactory({
        sessionKey: rawSessionKey,
        scopeKey,
        workspaceDir,
        agentWorkspaceDir,
        cfg: resolvedCfg,
    });
    await (0, registry_js_1.updateRegistry)({
        containerName: backend.runtimeId,
        backendId: backend.id,
        runtimeLabel: backend.runtimeLabel,
        sessionKey: scopeKey,
        createdAtMs: Date.now(),
        lastUsedAtMs: Date.now(),
        image: backend.configLabel ?? resolvedCfg.docker.image,
        configLabelKind: backend.configLabelKind ?? "Image",
    });
    const evaluateEnabled = params.config?.browser?.evaluateEnabled ?? browser_profiles_js_1.DEFAULT_BROWSER_EVALUATE_ENABLED;
    const bridgeAuth = cfg.browser.enabled
        ? await (async () => {
            // Sandbox browser bridge server runs on a loopback TCP port; always wire up
            // the same auth that loopback browser clients will send (token/password).
            const cfgForAuth = params.config ?? (0, config_js_1.loadConfig)();
            let browserAuth = (0, browser_control_auth_js_1.resolveBrowserControlAuth)(cfgForAuth);
            try {
                const ensured = await (0, browser_control_auth_js_1.ensureBrowserControlAuth)({ cfg: cfgForAuth });
                browserAuth = ensured.auth;
            }
            catch (error) {
                const message = error instanceof Error ? error.message : JSON.stringify(error);
                runtime_js_1.defaultRuntime.error?.(`Sandbox browser auth ensure failed: ${message}`);
            }
            return browserAuth;
        })()
        : undefined;
    if (resolvedCfg.browser.enabled && backend.capabilities?.browser !== true) {
        throw new Error(`Sandbox backend "${resolvedCfg.backend}" does not support browser sandboxes yet.`);
    }
    const browser = resolvedCfg.browser.enabled && backend.capabilities?.browser === true
        ? await (0, browser_js_1.ensureSandboxBrowser)({
            scopeKey,
            workspaceDir,
            agentWorkspaceDir,
            cfg: resolvedCfg,
            evaluateEnabled,
            bridgeAuth,
        })
        : null;
    const sandboxContext = {
        enabled: true,
        backendId: backend.id,
        sessionKey: rawSessionKey,
        workspaceDir,
        agentWorkspaceDir,
        workspaceAccess: resolvedCfg.workspaceAccess,
        runtimeId: backend.runtimeId,
        runtimeLabel: backend.runtimeLabel,
        containerName: backend.runtimeId,
        containerWorkdir: backend.workdir,
        docker: resolvedCfg.docker,
        tools: resolvedCfg.tools,
        browserAllowHostControl: resolvedCfg.browser.allowHostControl,
        browser: browser ?? undefined,
        backend,
    };
    sandboxContext.fsBridge =
        backend.createFsBridge?.({ sandbox: sandboxContext }) ??
            (0, fs_bridge_js_1.createSandboxFsBridge)({ sandbox: sandboxContext });
    return sandboxContext;
}
async function ensureSandboxWorkspaceForSession(params) {
    const resolved = resolveSandboxSession(params);
    if (!resolved) {
        return null;
    }
    const { rawSessionKey, cfg, runtime } = resolved;
    const { workspaceDir } = await ensureSandboxWorkspaceLayout({
        cfg,
        agentId: runtime.agentId,
        rawSessionKey,
        config: params.config,
        workspaceDir: params.workspaceDir,
    });
    return {
        workspaceDir,
        containerWorkdir: cfg.docker.workdir,
    };
}
