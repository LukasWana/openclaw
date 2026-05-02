"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveGatewayCredentialsWithSecretInputs = exports.__testing = void 0;
exports.buildGatewayConnectionDetails = buildGatewayConnectionDetails;
exports.resolveExplicitGatewayAuth = resolveExplicitGatewayAuth;
exports.ensureExplicitGatewayAuth = ensureExplicitGatewayAuth;
exports.callGatewayScoped = callGatewayScoped;
exports.callGatewayCli = callGatewayCli;
exports.callGatewayLeastPrivilege = callGatewayLeastPrivilege;
exports.callGateway = callGateway;
exports.randomIdempotencyKey = randomIdempotencyKey;
const node_crypto_1 = require("node:crypto");
const io_js_1 = require("../config/io.js");
const paths_js_1 = require("../config/paths.js");
const device_identity_js_1 = require("../infra/device-identity.js");
const gateway_js_1 = require("../infra/tls/gateway.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const version_js_1 = require("../version.js");
const client_js_1 = require("./client.js");
const connection_details_js_1 = require("./connection-details.js");
const credentials_secret_inputs_js_1 = require("./credentials-secret-inputs.js");
Object.defineProperty(exports, "resolveGatewayCredentialsWithSecretInputs", { enumerable: true, get: function () { return credentials_secret_inputs_js_1.resolveGatewayCredentialsWithSecretInputs; } });
const credentials_js_1 = require("./credentials.js");
const explicit_connection_policy_js_1 = require("./explicit-connection-policy.js");
const method_scopes_js_1 = require("./method-scopes.js");
const index_js_1 = require("./protocol/index.js");
const defaultCreateGatewayClient = (opts) => new client_js_1.GatewayClient(opts);
const defaultGatewayCallDeps = {
    createGatewayClient: defaultCreateGatewayClient,
    loadConfig: io_js_1.loadConfig,
    loadOrCreateDeviceIdentity: device_identity_js_1.loadOrCreateDeviceIdentity,
    resolveGatewayPort: paths_js_1.resolveGatewayPort,
    resolveConfigPath: paths_js_1.resolveConfigPath,
    resolveStateDir: paths_js_1.resolveStateDir,
    loadGatewayTlsRuntime: gateway_js_1.loadGatewayTlsRuntime,
};
const gatewayCallDeps = {
    ...defaultGatewayCallDeps,
};
function resolveGatewayClientDisplayName(opts) {
    if (opts.clientDisplayName) {
        return opts.clientDisplayName;
    }
    const clientName = opts.clientName ?? message_channel_js_1.GATEWAY_CLIENT_NAMES.CLI;
    const mode = opts.mode ?? message_channel_js_1.GATEWAY_CLIENT_MODES.CLI;
    if (mode !== message_channel_js_1.GATEWAY_CLIENT_MODES.BACKEND && clientName !== message_channel_js_1.GATEWAY_CLIENT_NAMES.GATEWAY_CLIENT) {
        return undefined;
    }
    const method = opts.method.trim();
    return method ? `gateway:${method}` : "gateway:request";
}
function loadGatewayConfig() {
    const loadConfigFn = typeof gatewayCallDeps.loadConfig === "function"
        ? gatewayCallDeps.loadConfig
        : typeof defaultGatewayCallDeps.loadConfig === "function"
            ? defaultGatewayCallDeps.loadConfig
            : io_js_1.loadConfig;
    return loadConfigFn();
}
function resolveGatewayStateDir(env) {
    const resolveStateDirFn = typeof gatewayCallDeps.resolveStateDir === "function"
        ? gatewayCallDeps.resolveStateDir
        : paths_js_1.resolveStateDir;
    return resolveStateDirFn(env);
}
function resolveGatewayConfigPath(env) {
    const resolveConfigPathFn = typeof gatewayCallDeps.resolveConfigPath === "function"
        ? gatewayCallDeps.resolveConfigPath
        : paths_js_1.resolveConfigPath;
    return resolveConfigPathFn(env, resolveGatewayStateDir(env));
}
function resolveGatewayPortValue(config, env) {
    const resolveGatewayPortFn = typeof gatewayCallDeps.resolveGatewayPort === "function"
        ? gatewayCallDeps.resolveGatewayPort
        : paths_js_1.resolveGatewayPort;
    return resolveGatewayPortFn(config, env);
}
function buildGatewayConnectionDetails(options = {}) {
    return (0, connection_details_js_1.buildGatewayConnectionDetailsWithResolvers)(options, {
        loadConfig: () => loadGatewayConfig(),
        resolveConfigPath: (env) => resolveGatewayConfigPath(env),
        resolveGatewayPort: (config, env) => resolveGatewayPortValue(config, env),
    });
}
exports.__testing = {
    setDepsForTests(deps) {
        gatewayCallDeps.createGatewayClient =
            deps?.createGatewayClient ?? defaultGatewayCallDeps.createGatewayClient;
        gatewayCallDeps.loadConfig = deps?.loadConfig ?? defaultGatewayCallDeps.loadConfig;
        gatewayCallDeps.loadOrCreateDeviceIdentity =
            deps?.loadOrCreateDeviceIdentity ?? defaultGatewayCallDeps.loadOrCreateDeviceIdentity;
        gatewayCallDeps.resolveGatewayPort =
            deps?.resolveGatewayPort ?? defaultGatewayCallDeps.resolveGatewayPort;
        gatewayCallDeps.resolveConfigPath =
            deps?.resolveConfigPath ?? defaultGatewayCallDeps.resolveConfigPath;
        gatewayCallDeps.resolveStateDir =
            deps?.resolveStateDir ?? defaultGatewayCallDeps.resolveStateDir;
        gatewayCallDeps.loadGatewayTlsRuntime =
            deps?.loadGatewayTlsRuntime ?? defaultGatewayCallDeps.loadGatewayTlsRuntime;
    },
    setCreateGatewayClientForTests(createGatewayClient) {
        gatewayCallDeps.createGatewayClient =
            createGatewayClient ?? defaultGatewayCallDeps.createGatewayClient;
    },
    resetDepsForTests() {
        gatewayCallDeps.createGatewayClient = defaultGatewayCallDeps.createGatewayClient;
        gatewayCallDeps.loadConfig = defaultGatewayCallDeps.loadConfig;
        gatewayCallDeps.loadOrCreateDeviceIdentity = defaultGatewayCallDeps.loadOrCreateDeviceIdentity;
        gatewayCallDeps.resolveGatewayPort = defaultGatewayCallDeps.resolveGatewayPort;
        gatewayCallDeps.resolveConfigPath = defaultGatewayCallDeps.resolveConfigPath;
        gatewayCallDeps.resolveStateDir = defaultGatewayCallDeps.resolveStateDir;
        gatewayCallDeps.loadGatewayTlsRuntime = defaultGatewayCallDeps.loadGatewayTlsRuntime;
    },
};
function resolveDeviceIdentityForGatewayCall() {
    // Shared-auth local calls should still stay device-bound so operator scopes
    // remain available for detail RPCs such as status / system-presence /
    // last-heartbeat.
    try {
        return gatewayCallDeps.loadOrCreateDeviceIdentity();
    }
    catch {
        // Read-only or restricted environments should still be able to call the
        // gateway with token/password auth without crashing before the RPC.
        return null;
    }
}
function resolveExplicitGatewayAuth(opts) {
    const token = typeof opts?.token === "string" && opts.token.trim().length > 0 ? opts.token.trim() : undefined;
    const password = typeof opts?.password === "string" && opts.password.trim().length > 0
        ? opts.password.trim()
        : undefined;
    return { token, password };
}
function ensureExplicitGatewayAuth(params) {
    if (!params.urlOverride) {
        return;
    }
    // URL overrides are untrusted redirects and can move WebSocket traffic off the intended host.
    // Never allow an override to silently reuse implicit credentials or device token fallback.
    const explicitToken = params.explicitAuth?.token;
    const explicitPassword = params.explicitAuth?.password;
    if (params.urlOverrideSource === "cli" && (explicitToken || explicitPassword)) {
        return;
    }
    const hasResolvedAuth = params.resolvedAuth?.token ||
        params.resolvedAuth?.password ||
        explicitToken ||
        explicitPassword;
    // Env overrides are supported for deployment ergonomics, but only when explicit auth is available.
    // This avoids implicit device-token fallback against attacker-controlled WSS endpoints.
    if (params.urlOverrideSource === "env" && hasResolvedAuth) {
        return;
    }
    const message = [
        "gateway url override requires explicit credentials",
        params.errorHint,
        params.configPath ? `Config: ${params.configPath}` : undefined,
    ]
        .filter(Boolean)
        .join("\n");
    throw new Error(message);
}
function resolveGatewayCallTimeout(timeoutValue) {
    const timeoutMs = typeof timeoutValue === "number" && Number.isFinite(timeoutValue) ? timeoutValue : 10000;
    const safeTimerTimeoutMs = Math.max(1, Math.min(Math.floor(timeoutMs), 2147483647));
    return { timeoutMs, safeTimerTimeoutMs };
}
function resolveGatewayCallContext(opts) {
    const cliUrlOverride = (0, credentials_js_1.trimToUndefined)(opts.url);
    const explicitAuth = resolveExplicitGatewayAuth({ token: opts.token, password: opts.password });
    const envUrlOverride = cliUrlOverride
        ? undefined
        : (0, credentials_js_1.trimToUndefined)(process.env.OPENCLAW_GATEWAY_URL);
    const urlOverride = cliUrlOverride ?? envUrlOverride;
    const urlOverrideSource = cliUrlOverride ? "cli" : envUrlOverride ? "env" : undefined;
    const canSkipConfigLoad = (0, explicit_connection_policy_js_1.canSkipGatewayConfigLoad)({
        config: opts.config,
        urlOverride,
        explicitAuth,
    });
    const config = opts.config ?? (canSkipConfigLoad ? {} : loadGatewayConfig());
    const configPath = opts.configPath ?? resolveGatewayConfigPath(process.env);
    const isRemoteMode = config.gateway?.mode === "remote";
    const remote = isRemoteMode
        ? config.gateway?.remote
        : undefined;
    const remoteUrl = (0, credentials_js_1.trimToUndefined)(remote?.url);
    return {
        config,
        configPath,
        isRemoteMode,
        remote,
        urlOverride,
        urlOverrideSource,
        remoteUrl,
        explicitAuth,
    };
}
function ensureRemoteModeUrlConfigured(context) {
    if (!context.isRemoteMode || context.urlOverride || context.remoteUrl) {
        return;
    }
    throw new Error([
        "gateway remote mode misconfigured: gateway.remote.url missing",
        `Config: ${context.configPath}`,
        "Fix: set gateway.remote.url, or set gateway.mode=local.",
    ].join("\n"));
}
async function resolveGatewayCredentials(context) {
    return resolveGatewayCredentialsWithEnv(context, process.env);
}
async function resolveGatewayCredentialsWithEnv(context, env) {
    if (context.explicitAuth.token || context.explicitAuth.password) {
        return {
            token: context.explicitAuth.token,
            password: context.explicitAuth.password,
        };
    }
    return (0, credentials_secret_inputs_js_1.resolveGatewayCredentialsWithSecretInputs)({
        config: context.config,
        explicitAuth: context.explicitAuth,
        urlOverride: context.urlOverride,
        urlOverrideSource: context.urlOverrideSource,
        env,
        modeOverride: context.modeOverride,
        localTokenPrecedence: context.localTokenPrecedence,
        localPasswordPrecedence: context.localPasswordPrecedence,
        remoteTokenPrecedence: context.remoteTokenPrecedence,
        remotePasswordPrecedence: context.remotePasswordPrecedence,
        remoteTokenFallback: context.remoteTokenFallback,
        remotePasswordFallback: context.remotePasswordFallback,
    });
}
async function resolveGatewayTlsFingerprint(params) {
    const { opts, context, url } = params;
    const useLocalTls = context.config.gateway?.tls?.enabled === true &&
        !context.urlOverrideSource &&
        !context.remoteUrl &&
        url.startsWith("wss://");
    const tlsRuntime = useLocalTls
        ? await gatewayCallDeps.loadGatewayTlsRuntime(context.config.gateway?.tls)
        : undefined;
    const overrideTlsFingerprint = (0, credentials_js_1.trimToUndefined)(opts.tlsFingerprint);
    const remoteTlsFingerprint = 
    // Env overrides may still inherit configured remote TLS pinning for private cert deployments.
    // CLI overrides remain explicit-only and intentionally skip config remote TLS to avoid
    // accidentally pinning against caller-supplied target URLs.
    context.isRemoteMode && context.urlOverrideSource !== "cli"
        ? (0, credentials_js_1.trimToUndefined)(context.remote?.tlsFingerprint)
        : undefined;
    return (overrideTlsFingerprint ||
        remoteTlsFingerprint ||
        (tlsRuntime?.enabled ? tlsRuntime.fingerprintSha256 : undefined));
}
function formatGatewayCloseError(code, reason, connectionDetails) {
    const reasonText = (0, string_coerce_js_1.normalizeOptionalString)(reason) || "no close reason";
    const hint = code === 1006 ? "abnormal closure (no close frame)" : code === 1000 ? "normal closure" : "";
    const suffix = hint ? ` ${hint}` : "";
    return `gateway closed (${code}${suffix}): ${reasonText}\n${connectionDetails.message}`;
}
function formatGatewayTimeoutError(timeoutMs, connectionDetails) {
    return `gateway timeout after ${timeoutMs}ms\n${connectionDetails.message}`;
}
function ensureGatewaySupportsRequiredMethods(params) {
    const requiredMethods = Array.isArray(params.requiredMethods)
        ? params.requiredMethods.map((entry) => entry.trim()).filter((entry) => entry.length > 0)
        : [];
    if (requiredMethods.length === 0) {
        return;
    }
    const supportedMethods = new Set((Array.isArray(params.methods) ? params.methods : [])
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0));
    for (const method of requiredMethods) {
        if (supportedMethods.has(method)) {
            continue;
        }
        throw new Error([
            `active gateway does not support required method "${method}" for "${params.attemptedMethod}".`,
            "Update the gateway or run without SecretRefs.",
        ].join(" "));
    }
}
async function executeGatewayRequestWithScopes(params) {
    const { opts, scopes, url, token, password, tlsFingerprint, timeoutMs, safeTimerTimeoutMs } = params;
    // Yield to the event loop before starting the WebSocket connection.
    // On Windows with large dist bundles, heavy synchronous module loading
    // can starve the event loop, preventing timely processing of the
    // connect.challenge frame and causing handshake timeouts (#48736).
    await new Promise((r) => setImmediate(r));
    return await new Promise((resolve, reject) => {
        let settled = false;
        let ignoreClose = false;
        const stop = (err, value) => {
            if (settled) {
                return;
            }
            settled = true;
            clearTimeout(timer);
            if (err) {
                reject(err);
            }
            else {
                resolve(value);
            }
        };
        const client = gatewayCallDeps.createGatewayClient({
            url,
            token,
            password,
            tlsFingerprint,
            instanceId: opts.instanceId ?? (0, node_crypto_1.randomUUID)(),
            clientName: opts.clientName ?? message_channel_js_1.GATEWAY_CLIENT_NAMES.CLI,
            clientDisplayName: resolveGatewayClientDisplayName(opts),
            clientVersion: opts.clientVersion ?? version_js_1.VERSION,
            platform: opts.platform,
            mode: opts.mode ?? message_channel_js_1.GATEWAY_CLIENT_MODES.CLI,
            role: "operator",
            scopes,
            deviceIdentity: resolveDeviceIdentityForGatewayCall(),
            minProtocol: opts.minProtocol ?? index_js_1.PROTOCOL_VERSION,
            maxProtocol: opts.maxProtocol ?? index_js_1.PROTOCOL_VERSION,
            onHelloOk: async (hello) => {
                try {
                    ensureGatewaySupportsRequiredMethods({
                        requiredMethods: opts.requiredMethods,
                        methods: hello.features?.methods,
                        attemptedMethod: opts.method,
                    });
                    const result = await client.request(opts.method, opts.params, {
                        expectFinal: opts.expectFinal,
                        timeoutMs: opts.timeoutMs,
                    });
                    ignoreClose = true;
                    stop(undefined, result);
                    client.stop();
                }
                catch (err) {
                    ignoreClose = true;
                    client.stop();
                    stop(err);
                }
            },
            onClose: (code, reason) => {
                if (settled || ignoreClose) {
                    return;
                }
                ignoreClose = true;
                client.stop();
                stop(new Error(formatGatewayCloseError(code, reason, params.connectionDetails)));
            },
        });
        const timer = setTimeout(() => {
            ignoreClose = true;
            client.stop();
            stop(new Error(formatGatewayTimeoutError(timeoutMs, params.connectionDetails)));
        }, safeTimerTimeoutMs);
        client.start();
    });
}
async function callGatewayWithScopes(opts, scopes) {
    const { timeoutMs, safeTimerTimeoutMs } = resolveGatewayCallTimeout(opts.timeoutMs);
    const context = resolveGatewayCallContext(opts);
    const resolvedCredentials = await resolveGatewayCredentials(context);
    ensureExplicitGatewayAuth({
        urlOverride: context.urlOverride,
        urlOverrideSource: context.urlOverrideSource,
        explicitAuth: context.explicitAuth,
        resolvedAuth: resolvedCredentials,
        errorHint: "Fix: pass --token or --password (or gatewayToken in tools).",
        configPath: context.configPath,
    });
    ensureRemoteModeUrlConfigured(context);
    const connectionDetails = buildGatewayConnectionDetails({
        config: context.config,
        url: context.urlOverride,
        urlSource: context.urlOverrideSource,
        ...(opts.configPath ? { configPath: opts.configPath } : {}),
    });
    const url = connectionDetails.url;
    const tlsFingerprint = await resolveGatewayTlsFingerprint({ opts, context, url });
    const { token, password } = resolvedCredentials;
    return await executeGatewayRequestWithScopes({
        opts,
        scopes,
        url,
        token,
        password,
        tlsFingerprint,
        timeoutMs,
        safeTimerTimeoutMs,
        connectionDetails,
    });
}
async function callGatewayScoped(opts) {
    return await callGatewayWithScopes(opts, opts.scopes);
}
async function callGatewayCli(opts) {
    const scopes = Array.isArray(opts.scopes) ? opts.scopes : method_scopes_js_1.CLI_DEFAULT_OPERATOR_SCOPES;
    return await callGatewayWithScopes(opts, scopes);
}
async function callGatewayLeastPrivilege(opts) {
    const scopes = (0, method_scopes_js_1.resolveLeastPrivilegeOperatorScopesForMethod)(opts.method);
    return await callGatewayWithScopes(opts, scopes);
}
async function callGateway(opts) {
    if (Array.isArray(opts.scopes)) {
        return await callGatewayWithScopes(opts, opts.scopes);
    }
    const callerMode = opts.mode ?? message_channel_js_1.GATEWAY_CLIENT_MODES.BACKEND;
    const callerName = opts.clientName ?? message_channel_js_1.GATEWAY_CLIENT_NAMES.GATEWAY_CLIENT;
    if (callerMode === message_channel_js_1.GATEWAY_CLIENT_MODES.CLI || callerName === message_channel_js_1.GATEWAY_CLIENT_NAMES.CLI) {
        return await callGatewayCli(opts);
    }
    return await callGatewayLeastPrivilege({
        ...opts,
        mode: callerMode,
        clientName: callerName,
    });
}
function randomIdempotencyKey() {
    return (0, node_crypto_1.randomUUID)();
}
