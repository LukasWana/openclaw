"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DANGEROUS_SANDBOX_DOCKER_BOOLEAN_KEYS = void 0;
exports.resolveSandboxBrowserDockerCreateConfig = resolveSandboxBrowserDockerCreateConfig;
exports.resolveSandboxScope = resolveSandboxScope;
exports.resolveSandboxDockerConfig = resolveSandboxDockerConfig;
exports.resolveSandboxBrowserConfig = resolveSandboxBrowserConfig;
exports.resolveSandboxPruneConfig = resolveSandboxPruneConfig;
exports.resolveSandboxSshConfig = resolveSandboxSshConfig;
exports.resolveSandboxConfigForAgent = resolveSandboxConfigForAgent;
const types_secrets_js_1 = require("../../config/types.secrets.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const agent_scope_js_1 = require("../agent-scope.js");
const constants_js_1 = require("./constants.js");
const tool_policy_js_1 = require("./tool-policy.js");
exports.DANGEROUS_SANDBOX_DOCKER_BOOLEAN_KEYS = [
    "dangerouslyAllowReservedContainerTargets",
    "dangerouslyAllowExternalBindSources",
    "dangerouslyAllowContainerNamespaceJoin",
];
const DEFAULT_SANDBOX_SSH_COMMAND = "ssh";
const DEFAULT_SANDBOX_SSH_WORKSPACE_ROOT = "/tmp/openclaw-sandboxes";
function resolveDangerousSandboxDockerBooleans(agentDocker, globalDocker) {
    const resolved = {};
    for (const key of exports.DANGEROUS_SANDBOX_DOCKER_BOOLEAN_KEYS) {
        resolved[key] = agentDocker?.[key] ?? globalDocker?.[key];
    }
    return resolved;
}
function resolveSandboxBrowserDockerCreateConfig(params) {
    const browserNetwork = params.browser.network.trim();
    const base = {
        ...params.docker,
        // Browser container needs network access for Chrome, downloads, etc.
        network: browserNetwork || constants_js_1.DEFAULT_SANDBOX_BROWSER_NETWORK,
        // For hashing and consistency, treat browser image as the docker image even though we
        // pass it separately as the final `docker create` argument.
        image: params.browser.image,
    };
    return params.browser.binds !== undefined ? { ...base, binds: params.browser.binds } : base;
}
function resolveSandboxScope(params) {
    if (params.scope) {
        return params.scope;
    }
    if (typeof params.perSession === "boolean") {
        return params.perSession ? "session" : "shared";
    }
    return "agent";
}
function resolveSandboxDockerConfig(params) {
    const agentDocker = params.scope === "shared" ? undefined : params.agentDocker;
    const globalDocker = params.globalDocker;
    const env = agentDocker?.env
        ? { ...(globalDocker?.env ?? { LANG: "C.UTF-8" }), ...agentDocker.env }
        : (globalDocker?.env ?? { LANG: "C.UTF-8" });
    const ulimits = agentDocker?.ulimits
        ? { ...globalDocker?.ulimits, ...agentDocker.ulimits }
        : globalDocker?.ulimits;
    const binds = [...(globalDocker?.binds ?? []), ...(agentDocker?.binds ?? [])];
    return {
        image: agentDocker?.image ?? globalDocker?.image ?? constants_js_1.DEFAULT_SANDBOX_IMAGE,
        containerPrefix: agentDocker?.containerPrefix ??
            globalDocker?.containerPrefix ??
            constants_js_1.DEFAULT_SANDBOX_CONTAINER_PREFIX,
        workdir: agentDocker?.workdir ?? globalDocker?.workdir ?? constants_js_1.DEFAULT_SANDBOX_WORKDIR,
        readOnlyRoot: agentDocker?.readOnlyRoot ?? globalDocker?.readOnlyRoot ?? true,
        tmpfs: agentDocker?.tmpfs ?? globalDocker?.tmpfs ?? ["/tmp", "/var/tmp", "/run"],
        network: agentDocker?.network ?? globalDocker?.network ?? "none",
        user: agentDocker?.user ?? globalDocker?.user,
        capDrop: agentDocker?.capDrop ?? globalDocker?.capDrop ?? ["ALL"],
        env,
        setupCommand: agentDocker?.setupCommand ?? globalDocker?.setupCommand,
        pidsLimit: agentDocker?.pidsLimit ?? globalDocker?.pidsLimit,
        memory: agentDocker?.memory ?? globalDocker?.memory,
        memorySwap: agentDocker?.memorySwap ?? globalDocker?.memorySwap,
        cpus: agentDocker?.cpus ?? globalDocker?.cpus,
        ulimits,
        seccompProfile: agentDocker?.seccompProfile ?? globalDocker?.seccompProfile,
        apparmorProfile: agentDocker?.apparmorProfile ?? globalDocker?.apparmorProfile,
        dns: agentDocker?.dns ?? globalDocker?.dns,
        extraHosts: agentDocker?.extraHosts ?? globalDocker?.extraHosts,
        binds: binds.length ? binds : undefined,
        ...resolveDangerousSandboxDockerBooleans(agentDocker, globalDocker),
    };
}
function resolveSandboxBrowserConfig(params) {
    const agentBrowser = params.scope === "shared" ? undefined : params.agentBrowser;
    const globalBrowser = params.globalBrowser;
    const binds = [...(globalBrowser?.binds ?? []), ...(agentBrowser?.binds ?? [])];
    // Treat `binds: []` as an explicit override, so it can disable `docker.binds` for the browser container.
    const bindsConfigured = globalBrowser?.binds !== undefined || agentBrowser?.binds !== undefined;
    return {
        enabled: agentBrowser?.enabled ?? globalBrowser?.enabled ?? false,
        image: agentBrowser?.image ?? globalBrowser?.image ?? constants_js_1.DEFAULT_SANDBOX_BROWSER_IMAGE,
        containerPrefix: agentBrowser?.containerPrefix ??
            globalBrowser?.containerPrefix ??
            constants_js_1.DEFAULT_SANDBOX_BROWSER_PREFIX,
        network: agentBrowser?.network ?? globalBrowser?.network ?? constants_js_1.DEFAULT_SANDBOX_BROWSER_NETWORK,
        cdpPort: agentBrowser?.cdpPort ?? globalBrowser?.cdpPort ?? constants_js_1.DEFAULT_SANDBOX_BROWSER_CDP_PORT,
        cdpSourceRange: agentBrowser?.cdpSourceRange ?? globalBrowser?.cdpSourceRange,
        vncPort: agentBrowser?.vncPort ?? globalBrowser?.vncPort ?? constants_js_1.DEFAULT_SANDBOX_BROWSER_VNC_PORT,
        noVncPort: agentBrowser?.noVncPort ?? globalBrowser?.noVncPort ?? constants_js_1.DEFAULT_SANDBOX_BROWSER_NOVNC_PORT,
        headless: agentBrowser?.headless ?? globalBrowser?.headless ?? false,
        enableNoVnc: agentBrowser?.enableNoVnc ?? globalBrowser?.enableNoVnc ?? true,
        allowHostControl: agentBrowser?.allowHostControl ?? globalBrowser?.allowHostControl ?? false,
        autoStart: agentBrowser?.autoStart ?? globalBrowser?.autoStart ?? true,
        autoStartTimeoutMs: agentBrowser?.autoStartTimeoutMs ??
            globalBrowser?.autoStartTimeoutMs ??
            constants_js_1.DEFAULT_SANDBOX_BROWSER_AUTOSTART_TIMEOUT_MS,
        binds: bindsConfigured ? binds : undefined,
    };
}
function resolveSandboxPruneConfig(params) {
    const agentPrune = params.scope === "shared" ? undefined : params.agentPrune;
    const globalPrune = params.globalPrune;
    return {
        idleHours: agentPrune?.idleHours ?? globalPrune?.idleHours ?? constants_js_1.DEFAULT_SANDBOX_IDLE_HOURS,
        maxAgeDays: agentPrune?.maxAgeDays ?? globalPrune?.maxAgeDays ?? constants_js_1.DEFAULT_SANDBOX_MAX_AGE_DAYS,
    };
}
function normalizeRemoteRoot(value, fallback) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalString)(value) ?? fallback;
    const posix = normalized.replaceAll("\\", "/");
    if (!posix.startsWith("/")) {
        throw new Error(`Sandbox SSH workspaceRoot must be an absolute POSIX path: ${normalized}`);
    }
    return posix.replace(/\/+$/g, "") || "/";
}
function resolveSandboxSshConfig(params) {
    const agentSsh = params.scope === "shared" ? undefined : params.agentSsh;
    const globalSsh = params.globalSsh;
    return {
        target: (0, string_coerce_js_1.normalizeOptionalString)(agentSsh?.target ?? globalSsh?.target),
        command: (0, string_coerce_js_1.normalizeOptionalString)(agentSsh?.command ?? globalSsh?.command) ??
            DEFAULT_SANDBOX_SSH_COMMAND,
        workspaceRoot: normalizeRemoteRoot(agentSsh?.workspaceRoot ?? globalSsh?.workspaceRoot, DEFAULT_SANDBOX_SSH_WORKSPACE_ROOT),
        strictHostKeyChecking: agentSsh?.strictHostKeyChecking ?? globalSsh?.strictHostKeyChecking ?? true,
        updateHostKeys: agentSsh?.updateHostKeys ?? globalSsh?.updateHostKeys ?? true,
        identityFile: (0, string_coerce_js_1.normalizeOptionalString)(agentSsh?.identityFile ?? globalSsh?.identityFile),
        certificateFile: (0, string_coerce_js_1.normalizeOptionalString)(agentSsh?.certificateFile ?? globalSsh?.certificateFile),
        knownHostsFile: (0, string_coerce_js_1.normalizeOptionalString)(agentSsh?.knownHostsFile ?? globalSsh?.knownHostsFile),
        identityData: (0, types_secrets_js_1.normalizeSecretInputString)(agentSsh?.identityData ?? globalSsh?.identityData),
        certificateData: (0, types_secrets_js_1.normalizeSecretInputString)(agentSsh?.certificateData ?? globalSsh?.certificateData),
        knownHostsData: (0, types_secrets_js_1.normalizeSecretInputString)(agentSsh?.knownHostsData ?? globalSsh?.knownHostsData),
    };
}
function resolveSandboxConfigForAgent(cfg, agentId) {
    const agent = cfg?.agents?.defaults?.sandbox;
    // Agent-specific sandbox config overrides global
    let agentSandbox;
    const agentConfig = cfg && agentId ? (0, agent_scope_js_1.resolveAgentConfig)(cfg, agentId) : undefined;
    if (agentConfig?.sandbox) {
        agentSandbox = agentConfig.sandbox;
    }
    const legacyAgentSandbox = agentSandbox;
    const legacyDefaultSandbox = agent;
    const scope = resolveSandboxScope({
        scope: agentSandbox?.scope ?? agent?.scope,
        perSession: legacyAgentSandbox?.perSession ?? legacyDefaultSandbox?.perSession,
    });
    const toolPolicy = (0, tool_policy_js_1.resolveSandboxToolPolicyForAgent)(cfg, agentId);
    return {
        mode: agentSandbox?.mode ?? agent?.mode ?? "off",
        backend: agentSandbox?.backend?.trim() || agent?.backend?.trim() || "docker",
        scope,
        workspaceAccess: agentSandbox?.workspaceAccess ?? agent?.workspaceAccess ?? "none",
        workspaceRoot: agentSandbox?.workspaceRoot ?? agent?.workspaceRoot ?? constants_js_1.DEFAULT_SANDBOX_WORKSPACE_ROOT,
        docker: resolveSandboxDockerConfig({
            scope,
            globalDocker: agent?.docker,
            agentDocker: agentSandbox?.docker,
        }),
        ssh: resolveSandboxSshConfig({
            scope,
            globalSsh: agent?.ssh,
            agentSsh: agentSandbox?.ssh,
        }),
        browser: resolveSandboxBrowserConfig({
            scope,
            globalBrowser: agent?.browser,
            agentBrowser: agentSandbox?.browser,
        }),
        tools: {
            allow: toolPolicy.allow,
            deny: toolPolicy.deny,
        },
        prune: resolveSandboxPruneConfig({
            scope,
            globalPrune: agent?.prune,
            agentPrune: agentSandbox?.prune,
        }),
    };
}
