"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureSandboxBrowser = ensureSandboxBrowser;
const node_crypto_1 = __importDefault(require("node:crypto"));
const port_defaults_js_1 = require("../../config/port-defaults.js");
const browser_bridge_js_1 = require("../../plugin-sdk/browser-bridge.js");
const browser_profiles_js_1 = require("../../plugin-sdk/browser-profiles.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const browser_bridges_js_1 = require("./browser-bridges.js");
const config_hash_js_1 = require("./config-hash.js");
const config_js_1 = require("./config.js");
const constants_js_1 = require("./constants.js");
const docker_js_1 = require("./docker.js");
const novnc_auth_js_1 = require("./novnc-auth.js");
const registry_js_1 = require("./registry.js");
const shared_js_1 = require("./shared.js");
const tool_policy_js_1 = require("./tool-policy.js");
const validate_sandbox_security_js_1 = require("./validate-sandbox-security.js");
const workspace_mounts_js_1 = require("./workspace-mounts.js");
const HOT_BROWSER_WINDOW_MS = 5 * 60 * 1000;
const CDP_SOURCE_RANGE_ENV_KEY = "OPENCLAW_BROWSER_CDP_SOURCE_RANGE";
async function waitForSandboxCdp(params) {
    const deadline = Date.now() + Math.max(0, params.timeoutMs);
    const url = `http://127.0.0.1:${params.cdpPort}/json/version`;
    while (Date.now() < deadline) {
        try {
            const ctrl = new AbortController();
            const t = setTimeout(ctrl.abort.bind(ctrl), 1000);
            try {
                const res = await fetch(url, { signal: ctrl.signal });
                if (res.ok) {
                    return true;
                }
            }
            finally {
                clearTimeout(t);
            }
        }
        catch {
            // ignore
        }
        await new Promise((r) => setTimeout(r, 150));
    }
    return false;
}
function buildSandboxBrowserResolvedConfig(params) {
    const cdpHost = "127.0.0.1";
    const cdpPortRange = (0, port_defaults_js_1.deriveDefaultBrowserCdpPortRange)(params.controlPort);
    return {
        enabled: true,
        evaluateEnabled: params.evaluateEnabled,
        controlPort: params.controlPort,
        cdpProtocol: "http",
        cdpHost,
        cdpIsLoopback: true,
        cdpPortRangeStart: cdpPortRange.start,
        cdpPortRangeEnd: cdpPortRange.end,
        remoteCdpTimeoutMs: 1500,
        remoteCdpHandshakeTimeoutMs: 3000,
        color: browser_profiles_js_1.DEFAULT_OPENCLAW_BROWSER_COLOR,
        executablePath: undefined,
        headless: params.headless,
        noSandbox: false,
        attachOnly: true,
        defaultProfile: browser_profiles_js_1.DEFAULT_OPENCLAW_BROWSER_PROFILE_NAME,
        extraArgs: [],
        profiles: {
            [browser_profiles_js_1.DEFAULT_OPENCLAW_BROWSER_PROFILE_NAME]: {
                cdpPort: params.cdpPort,
                color: browser_profiles_js_1.DEFAULT_OPENCLAW_BROWSER_COLOR,
            },
        },
    };
}
async function ensureSandboxBrowserImage(image) {
    const result = await (0, docker_js_1.execDocker)(["image", "inspect", image], {
        allowFailure: true,
    });
    if (result.code === 0) {
        return;
    }
    throw new Error(`Sandbox browser image not found: ${image}. Build it with scripts/sandbox-browser-setup.sh.`);
}
async function ensureDockerNetwork(network, opts) {
    (0, validate_sandbox_security_js_1.validateNetworkMode)(network, {
        allowContainerNamespaceJoin: opts?.allowContainerNamespaceJoin === true,
    });
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(network) ?? "";
    if (!normalized || normalized === "bridge" || normalized === "none") {
        return;
    }
    const inspect = await (0, docker_js_1.execDocker)(["network", "inspect", network], { allowFailure: true });
    if (inspect.code === 0) {
        return;
    }
    await (0, docker_js_1.execDocker)(["network", "create", "--driver", "bridge", network]);
}
async function ensureSandboxBrowser(params) {
    if (!params.cfg.browser.enabled) {
        return null;
    }
    if (!(0, tool_policy_js_1.isToolAllowed)(params.cfg.tools, "browser")) {
        return null;
    }
    const slug = params.cfg.scope === "shared" ? "shared" : (0, shared_js_1.slugifySessionKey)(params.scopeKey);
    const name = `${params.cfg.browser.containerPrefix}${slug}`;
    const containerName = name.slice(0, 63);
    const state = await (0, docker_js_1.dockerContainerState)(containerName);
    const browserImage = params.cfg.browser.image ?? constants_js_1.DEFAULT_SANDBOX_BROWSER_IMAGE;
    const cdpSourceRange = (0, string_coerce_js_1.normalizeOptionalString)(params.cfg.browser.cdpSourceRange);
    const browserDockerCfg = (0, config_js_1.resolveSandboxBrowserDockerCreateConfig)({
        docker: params.cfg.docker,
        browser: { ...params.cfg.browser, image: browserImage },
    });
    const expectedHash = (0, config_hash_js_1.computeSandboxBrowserConfigHash)({
        docker: browserDockerCfg,
        browser: {
            cdpPort: params.cfg.browser.cdpPort,
            vncPort: params.cfg.browser.vncPort,
            noVncPort: params.cfg.browser.noVncPort,
            headless: params.cfg.browser.headless,
            enableNoVnc: params.cfg.browser.enableNoVnc,
            autoStartTimeoutMs: params.cfg.browser.autoStartTimeoutMs,
            cdpSourceRange,
        },
        securityEpoch: constants_js_1.SANDBOX_BROWSER_SECURITY_HASH_EPOCH,
        workspaceAccess: params.cfg.workspaceAccess,
        workspaceDir: params.workspaceDir,
        agentWorkspaceDir: params.agentWorkspaceDir,
        mountFormatVersion: workspace_mounts_js_1.SANDBOX_MOUNT_FORMAT_VERSION,
    });
    const now = Date.now();
    let hasContainer = state.exists;
    let running = state.running;
    let currentHash = null;
    let hashMismatch = false;
    const noVncEnabled = (0, novnc_auth_js_1.isNoVncEnabled)(params.cfg.browser);
    let noVncPassword;
    if (hasContainer) {
        if (noVncEnabled) {
            noVncPassword =
                (await (0, docker_js_1.readDockerContainerEnvVar)(containerName, novnc_auth_js_1.NOVNC_PASSWORD_ENV_KEY)) ?? undefined;
        }
        const registry = await (0, registry_js_1.readBrowserRegistry)();
        const registryEntry = registry.entries.find((entry) => entry.containerName === containerName);
        currentHash = await (0, docker_js_1.readDockerContainerLabel)(containerName, "openclaw.configHash");
        hashMismatch = !currentHash || currentHash !== expectedHash;
        if (!currentHash) {
            currentHash = registryEntry?.configHash ?? null;
            hashMismatch = !currentHash || currentHash !== expectedHash;
        }
        if (hashMismatch) {
            const lastUsedAtMs = registryEntry?.lastUsedAtMs;
            const isHot = running && (typeof lastUsedAtMs !== "number" || now - lastUsedAtMs < HOT_BROWSER_WINDOW_MS);
            if (isHot) {
                const hint = (() => {
                    if (params.cfg.scope === "session") {
                        return `openclaw sandbox recreate --browser --session ${params.scopeKey}`;
                    }
                    if (params.cfg.scope === "agent") {
                        const agentId = (0, shared_js_1.resolveSandboxAgentId)(params.scopeKey) ?? "main";
                        return `openclaw sandbox recreate --browser --agent ${agentId}`;
                    }
                    return "openclaw sandbox recreate --browser --all";
                })();
                runtime_js_1.defaultRuntime.log(`Sandbox browser config changed for ${containerName} (recently used). Recreate to apply: ${hint}`);
            }
            else {
                await (0, docker_js_1.execDocker)(["rm", "-f", containerName], { allowFailure: true });
                hasContainer = false;
                running = false;
            }
        }
    }
    if (!hasContainer) {
        if (noVncEnabled) {
            noVncPassword = (0, novnc_auth_js_1.generateNoVncPassword)();
        }
        await ensureDockerNetwork(browserDockerCfg.network, {
            allowContainerNamespaceJoin: browserDockerCfg.dangerouslyAllowContainerNamespaceJoin === true,
        });
        await ensureSandboxBrowserImage(browserImage);
        // Derive effective CDP source range: explicit config > Docker network gateway > fail-closed.
        // Only IPv4 gateways are usable for auto-derivation because the CDP relay
        // binds on 0.0.0.0 (IPv4); an IPv6 CIDR would cause an address-family mismatch.
        let effectiveCdpSourceRange = cdpSourceRange;
        if (!effectiveCdpSourceRange) {
            // Only auto-derive from gateway for bridge-style networks where inbound
            // CDP traffic reliably comes from the Docker gateway IP. Non-bridge drivers
            // (macvlan, ipvlan, overlay, etc.) may route traffic from other source IPs,
            // so they require explicit cdpSourceRange config.
            const driver = await (0, docker_js_1.readDockerNetworkDriver)(browserDockerCfg.network);
            const isBridgeLike = !driver || driver === "bridge";
            if (isBridgeLike) {
                const gateway = await (0, docker_js_1.readDockerNetworkGateway)(browserDockerCfg.network);
                if (gateway && !gateway.includes(":")) {
                    effectiveCdpSourceRange = `${gateway}/32`;
                }
            }
        }
        // network="none" has no IPAM gateway by design and no peer container risk;
        // use loopback range so the socat CDP relay still starts.
        if (!effectiveCdpSourceRange && browserDockerCfg.network.trim().toLowerCase() === "none") {
            effectiveCdpSourceRange = "127.0.0.1/32";
        }
        if (!effectiveCdpSourceRange) {
            throw new Error(`Cannot derive CDP source range for sandbox browser on network "${browserDockerCfg.network}". ` +
                `Set agents.defaults.sandbox.browser.cdpSourceRange explicitly.`);
        }
        const args = (0, docker_js_1.buildSandboxCreateArgs)({
            name: containerName,
            cfg: browserDockerCfg,
            scopeKey: params.scopeKey,
            labels: {
                "openclaw.sandboxBrowser": "1",
                "openclaw.browserConfigEpoch": constants_js_1.SANDBOX_BROWSER_SECURITY_HASH_EPOCH,
            },
            configHash: expectedHash,
            includeBinds: false,
            bindSourceRoots: [params.workspaceDir, params.agentWorkspaceDir],
        });
        (0, workspace_mounts_js_1.appendWorkspaceMountArgs)({
            args,
            workspaceDir: params.workspaceDir,
            agentWorkspaceDir: params.agentWorkspaceDir,
            workdir: params.cfg.docker.workdir,
            workspaceAccess: params.cfg.workspaceAccess,
        });
        if (browserDockerCfg.binds?.length) {
            for (const bind of browserDockerCfg.binds) {
                args.push("-v", bind);
            }
        }
        args.push("-p", `127.0.0.1::${params.cfg.browser.cdpPort}`);
        if (noVncEnabled) {
            args.push("-p", `127.0.0.1::${params.cfg.browser.noVncPort}`);
        }
        args.push("-e", `OPENCLAW_BROWSER_HEADLESS=${params.cfg.browser.headless ? "1" : "0"}`);
        args.push("-e", `OPENCLAW_BROWSER_ENABLE_NOVNC=${params.cfg.browser.enableNoVnc ? "1" : "0"}`);
        args.push("-e", `OPENCLAW_BROWSER_CDP_PORT=${params.cfg.browser.cdpPort}`);
        args.push("-e", `OPENCLAW_BROWSER_AUTO_START_TIMEOUT_MS=${params.cfg.browser.autoStartTimeoutMs}`);
        if (effectiveCdpSourceRange) {
            args.push("-e", `${CDP_SOURCE_RANGE_ENV_KEY}=${effectiveCdpSourceRange}`);
        }
        args.push("-e", `OPENCLAW_BROWSER_VNC_PORT=${params.cfg.browser.vncPort}`);
        args.push("-e", `OPENCLAW_BROWSER_NOVNC_PORT=${params.cfg.browser.noVncPort}`);
        args.push("-e", "OPENCLAW_BROWSER_NO_SANDBOX=1");
        if (noVncEnabled && noVncPassword) {
            args.push("-e", `${novnc_auth_js_1.NOVNC_PASSWORD_ENV_KEY}=${noVncPassword}`);
        }
        args.push(browserImage);
        await (0, docker_js_1.execDocker)(args);
        await (0, docker_js_1.execDocker)(["start", containerName]);
    }
    else if (!running) {
        await (0, docker_js_1.execDocker)(["start", containerName]);
    }
    const mappedCdp = await (0, docker_js_1.readDockerPort)(containerName, params.cfg.browser.cdpPort);
    if (!mappedCdp) {
        throw new Error(`Failed to resolve CDP port mapping for ${containerName}.`);
    }
    const mappedNoVnc = noVncEnabled
        ? await (0, docker_js_1.readDockerPort)(containerName, params.cfg.browser.noVncPort)
        : null;
    if (noVncEnabled && !noVncPassword) {
        noVncPassword =
            (await (0, docker_js_1.readDockerContainerEnvVar)(containerName, novnc_auth_js_1.NOVNC_PASSWORD_ENV_KEY)) ?? undefined;
    }
    const existing = browser_bridges_js_1.BROWSER_BRIDGES.get(params.scopeKey);
    const existingProfile = existing
        ? (0, browser_profiles_js_1.resolveProfile)(existing.bridge.state.resolved, browser_profiles_js_1.DEFAULT_OPENCLAW_BROWSER_PROFILE_NAME)
        : null;
    let desiredAuthToken = (0, string_coerce_js_1.normalizeOptionalString)(params.bridgeAuth?.token);
    let desiredAuthPassword = (0, string_coerce_js_1.normalizeOptionalString)(params.bridgeAuth?.password);
    if (!desiredAuthToken && !desiredAuthPassword) {
        desiredAuthToken = existing?.authToken;
        desiredAuthPassword = existing?.authPassword;
        if (!desiredAuthToken && !desiredAuthPassword) {
            desiredAuthToken = node_crypto_1.default.randomBytes(24).toString("hex");
        }
    }
    const shouldReuse = existing && existing.containerName === containerName && existingProfile?.cdpPort === mappedCdp;
    const authMatches = !existing ||
        (existing.authToken === desiredAuthToken && existing.authPassword === desiredAuthPassword);
    if (existing && !shouldReuse) {
        await (0, browser_bridge_js_1.stopBrowserBridgeServer)(existing.bridge.server).catch(() => undefined);
        browser_bridges_js_1.BROWSER_BRIDGES.delete(params.scopeKey);
    }
    if (existing && shouldReuse && !authMatches) {
        await (0, browser_bridge_js_1.stopBrowserBridgeServer)(existing.bridge.server).catch(() => undefined);
        browser_bridges_js_1.BROWSER_BRIDGES.delete(params.scopeKey);
    }
    const bridge = (() => {
        if (shouldReuse && authMatches && existing) {
            return existing.bridge;
        }
        return null;
    })();
    const ensureBridge = async () => {
        if (bridge) {
            return bridge;
        }
        const onEnsureAttachTarget = params.cfg.browser.autoStart
            ? async () => {
                const currentState = await (0, docker_js_1.dockerContainerState)(containerName);
                if (currentState.exists && !currentState.running) {
                    await (0, docker_js_1.execDocker)(["start", containerName]);
                }
                const ok = await waitForSandboxCdp({
                    cdpPort: mappedCdp,
                    timeoutMs: params.cfg.browser.autoStartTimeoutMs,
                });
                if (!ok) {
                    await (0, docker_js_1.execDocker)(["rm", "-f", containerName], { allowFailure: true });
                    throw new Error(`Sandbox browser CDP did not become reachable on 127.0.0.1:${mappedCdp} within ${params.cfg.browser.autoStartTimeoutMs}ms. The hung container has been forcefully removed.`);
                }
            }
            : undefined;
        return await (0, browser_bridge_js_1.startBrowserBridgeServer)({
            resolved: buildSandboxBrowserResolvedConfig({
                controlPort: 0,
                cdpPort: mappedCdp,
                headless: params.cfg.browser.headless,
                evaluateEnabled: params.evaluateEnabled ?? browser_profiles_js_1.DEFAULT_BROWSER_EVALUATE_ENABLED,
            }),
            authToken: desiredAuthToken,
            authPassword: desiredAuthPassword,
            onEnsureAttachTarget,
            resolveSandboxNoVncToken: novnc_auth_js_1.consumeNoVncObserverToken,
        });
    };
    const resolvedBridge = await ensureBridge();
    if (!shouldReuse || !authMatches) {
        browser_bridges_js_1.BROWSER_BRIDGES.set(params.scopeKey, {
            bridge: resolvedBridge,
            containerName,
            authToken: desiredAuthToken,
            authPassword: desiredAuthPassword,
        });
    }
    await (0, registry_js_1.updateBrowserRegistry)({
        containerName,
        sessionKey: params.scopeKey,
        createdAtMs: now,
        lastUsedAtMs: now,
        image: browserImage,
        configHash: hashMismatch && running ? (currentHash ?? undefined) : expectedHash,
        cdpPort: mappedCdp,
        noVncPort: mappedNoVnc ?? undefined,
    });
    const noVncUrl = mappedNoVnc && noVncEnabled
        ? (() => {
            const token = (0, novnc_auth_js_1.issueNoVncObserverToken)({
                noVncPort: mappedNoVnc,
                password: noVncPassword,
            });
            return (0, novnc_auth_js_1.buildNoVncObserverTokenUrl)(resolvedBridge.baseUrl, token);
        })()
        : undefined;
    return {
        bridgeUrl: resolvedBridge.baseUrl,
        noVncUrl,
        containerName,
    };
}
