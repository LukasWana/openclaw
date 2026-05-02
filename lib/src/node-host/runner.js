"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildNodeInvokeResultParams = void 0;
exports.resolveNodeHostGatewayCredentials = resolveNodeHostGatewayCredentials;
exports.runNodeHost = runNodeHost;
const config_js_1 = require("../config/config.js");
const client_js_1 = require("../gateway/client.js");
const connection_auth_js_1 = require("../gateway/connection-auth.js");
const client_info_js_1 = require("../gateway/protocol/client-info.js");
const device_identity_js_1 = require("../infra/device-identity.js");
const executable_path_js_1 = require("../infra/executable-path.js");
const machine_name_js_1 = require("../infra/machine-name.js");
const node_commands_js_1 = require("../infra/node-commands.js");
const path_env_js_1 = require("../infra/path-env.js");
const version_js_1 = require("../version.js");
const config_js_2 = require("./config.js");
const invoke_js_1 = require("./invoke.js");
Object.defineProperty(exports, "buildNodeInvokeResultParams", { enumerable: true, get: function () { return invoke_js_1.buildNodeInvokeResultParams; } });
const plugin_node_host_js_1 = require("./plugin-node-host.js");
const DEFAULT_NODE_PATH = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin";
function writeStderrLine(message) {
    process.stderr.write(`${message}\n`);
}
function resolveExecutablePathFromEnv(bin, pathEnv) {
    if (bin.includes("/") || bin.includes("\\")) {
        return null;
    }
    return (0, executable_path_js_1.resolveExecutableFromPathEnv)(bin, pathEnv) ?? null;
}
function resolveSkillBinTrustEntries(bins, pathEnv) {
    const trustEntries = [];
    const seen = new Set();
    for (const bin of bins) {
        const name = bin.trim();
        if (!name) {
            continue;
        }
        const resolvedPath = resolveExecutablePathFromEnv(name, pathEnv);
        if (!resolvedPath) {
            continue;
        }
        const key = `${name}\u0000${resolvedPath}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        trustEntries.push({ name, resolvedPath });
    }
    return trustEntries.toSorted((left, right) => left.name.localeCompare(right.name) || left.resolvedPath.localeCompare(right.resolvedPath));
}
class SkillBinsCache {
    constructor(fetch, pathEnv) {
        this.bins = [];
        this.lastRefresh = 0;
        this.ttlMs = 90000;
        this.fetch = fetch;
        this.pathEnv = pathEnv;
    }
    async current(force = false) {
        if (force || Date.now() - this.lastRefresh > this.ttlMs) {
            await this.refresh();
        }
        return this.bins;
    }
    async refresh() {
        try {
            const bins = await this.fetch();
            this.bins = resolveSkillBinTrustEntries(bins, this.pathEnv);
            this.lastRefresh = Date.now();
        }
        catch {
            if (!this.lastRefresh) {
                this.bins = [];
            }
        }
    }
}
function ensureNodePathEnv() {
    (0, path_env_js_1.ensureOpenClawCliOnPath)({ pathEnv: process.env.PATH ?? "" });
    const current = process.env.PATH ?? "";
    if (current.trim()) {
        return current;
    }
    process.env.PATH = DEFAULT_NODE_PATH;
    return DEFAULT_NODE_PATH;
}
async function resolveNodeHostGatewayCredentials(params) {
    const mode = params.config.gateway?.mode === "remote" ? "remote" : "local";
    const configForResolution = mode === "local" ? buildNodeHostLocalAuthConfig(params.config) : params.config;
    return await (0, connection_auth_js_1.resolveGatewayConnectionAuth)({
        config: configForResolution,
        env: params.env,
        localTokenPrecedence: "env-first",
        localPasswordPrecedence: "env-first", // pragma: allowlist secret
        remoteTokenPrecedence: "env-first",
        remotePasswordPrecedence: "env-first", // pragma: allowlist secret
    });
}
function buildNodeHostLocalAuthConfig(config) {
    if (!config.gateway?.remote?.token && !config.gateway?.remote?.password) {
        return config;
    }
    const nextConfig = structuredClone(config);
    if (nextConfig.gateway?.remote) {
        // Local node-host must not inherit gateway.remote.* auth material, which can
        // suppress GatewayClient device-token fallback and cause local token mismatches.
        nextConfig.gateway.remote.token = undefined;
        nextConfig.gateway.remote.password = undefined;
    }
    return nextConfig;
}
async function runNodeHost(opts) {
    const config = await (0, config_js_2.ensureNodeHostConfig)();
    const nodeId = opts.nodeId?.trim() || config.nodeId;
    if (nodeId !== config.nodeId) {
        config.nodeId = nodeId;
    }
    const displayName = opts.displayName?.trim() || config.displayName || (await (0, machine_name_js_1.getMachineDisplayName)());
    config.displayName = displayName;
    const gateway = {
        host: opts.gatewayHost,
        port: opts.gatewayPort,
        tls: opts.gatewayTls ?? (0, config_js_1.loadConfig)().gateway?.tls?.enabled ?? false,
        tlsFingerprint: opts.gatewayTlsFingerprint,
    };
    config.gateway = gateway;
    await (0, config_js_2.saveNodeHostConfig)(config);
    const cfg = (0, config_js_1.loadConfig)();
    await (0, plugin_node_host_js_1.ensureNodeHostPluginRegistry)({ config: cfg, env: process.env });
    const pluginNodeHost = (0, plugin_node_host_js_1.listRegisteredNodeHostCapsAndCommands)();
    const { token, password } = await resolveNodeHostGatewayCredentials({
        config: cfg,
        env: process.env,
    });
    const host = gateway.host ?? "127.0.0.1";
    const port = gateway.port ?? 18789;
    const scheme = gateway.tls ? "wss" : "ws";
    const url = `${scheme}://${host}:${port}`;
    const pathEnv = ensureNodePathEnv();
    const client = new client_js_1.GatewayClient({
        url,
        token: token || undefined,
        password: password || undefined,
        instanceId: nodeId,
        clientName: client_info_js_1.GATEWAY_CLIENT_NAMES.NODE_HOST,
        clientDisplayName: displayName,
        clientVersion: version_js_1.VERSION,
        platform: process.platform,
        mode: client_info_js_1.GATEWAY_CLIENT_MODES.NODE,
        role: "node",
        scopes: [],
        caps: ["system", ...pluginNodeHost.caps],
        commands: [
            ...node_commands_js_1.NODE_SYSTEM_RUN_COMMANDS,
            ...node_commands_js_1.NODE_EXEC_APPROVALS_COMMANDS,
            ...pluginNodeHost.commands,
        ],
        pathEnv,
        permissions: undefined,
        deviceIdentity: (0, device_identity_js_1.loadOrCreateDeviceIdentity)(),
        tlsFingerprint: gateway.tlsFingerprint,
        onEvent: (evt) => {
            if (evt.event !== "node.invoke.request") {
                return;
            }
            const payload = (0, invoke_js_1.coerceNodeInvokePayload)(evt.payload);
            if (!payload) {
                return;
            }
            void (0, invoke_js_1.handleInvoke)(payload, client, skillBins);
        },
        onConnectError: (err) => {
            // keep retrying (handled by GatewayClient)
            writeStderrLine(`node host gateway connect failed: ${err.message}`);
        },
        onClose: (code, reason) => {
            writeStderrLine(`node host gateway closed (${code}): ${reason}`);
        },
    });
    const skillBins = new SkillBinsCache(async () => {
        const res = await client.request("skills.bins", {});
        const bins = Array.isArray(res?.bins) ? res.bins.map((bin) => String(bin)) : [];
        return bins;
    }, pathEnv);
    client.start();
    await new Promise(() => { });
}
