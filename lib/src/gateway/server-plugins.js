"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setFallbackGatewayContext = setFallbackGatewayContext;
exports.setFallbackGatewayContextResolver = setFallbackGatewayContextResolver;
exports.setPluginSubagentOverridePolicies = setPluginSubagentOverridePolicies;
exports.createGatewaySubagentRuntime = createGatewaySubagentRuntime;
exports.loadGatewayPlugins = loadGatewayPlugins;
const node_crypto_1 = require("node:crypto");
const model_selection_js_1 = require("../agents/model-selection.js");
const plugin_auto_enable_js_1 = require("../config/plugin-auto-enable.js");
const channel_plugin_ids_js_1 = require("../plugins/channel-plugin-ids.js");
const config_state_js_1 = require("../plugins/config-state.js");
const loader_js_1 = require("../plugins/loader.js");
const registry_empty_js_1 = require("../plugins/registry-empty.js");
const runtime_js_1 = require("../plugins/runtime.js");
const gateway_request_scope_js_1 = require("../plugins/runtime/gateway-request-scope.js");
const load_context_js_1 = require("../plugins/runtime/load-context.js");
const global_singleton_js_1 = require("../shared/global-singleton.js");
const method_scopes_js_1 = require("./method-scopes.js");
const client_info_js_1 = require("./protocol/client-info.js");
const index_js_1 = require("./protocol/index.js");
const server_methods_js_1 = require("./server-methods.js");
// ── Fallback gateway context for non-WS paths (Telegram, WhatsApp, etc.) ──
// The WS path sets a per-request scope via AsyncLocalStorage, but channel
// adapters (Telegram polling, etc.) invoke the agent directly without going
// through handleGatewayRequest. We store the gateway context at startup so
// dispatchGatewayMethod can use it as a fallback.
const FALLBACK_GATEWAY_CONTEXT_STATE_KEY = Symbol.for("openclaw.fallbackGatewayContextState");
const getFallbackGatewayContextState = () => (0, global_singleton_js_1.resolveGlobalSingleton)(FALLBACK_GATEWAY_CONTEXT_STATE_KEY, () => ({
    context: undefined,
    resolveContext: undefined,
}));
function setFallbackGatewayContext(ctx) {
    const fallbackGatewayContextState = getFallbackGatewayContextState();
    fallbackGatewayContextState.context = ctx;
    fallbackGatewayContextState.resolveContext = undefined;
}
function setFallbackGatewayContextResolver(resolveContext) {
    const fallbackGatewayContextState = getFallbackGatewayContextState();
    fallbackGatewayContextState.resolveContext = resolveContext;
}
function getFallbackGatewayContext() {
    const fallbackGatewayContextState = getFallbackGatewayContextState();
    const resolved = fallbackGatewayContextState.resolveContext?.();
    return resolved ?? fallbackGatewayContextState.context;
}
const PLUGIN_SUBAGENT_POLICY_STATE_KEY = Symbol.for("openclaw.pluginSubagentOverridePolicyState");
const getPluginSubagentPolicyState = () => (0, global_singleton_js_1.resolveGlobalSingleton)(PLUGIN_SUBAGENT_POLICY_STATE_KEY, () => ({
    policies: {},
}));
function normalizeAllowedModelRef(raw) {
    const trimmed = raw.trim();
    if (!trimmed) {
        return null;
    }
    if (trimmed === "*") {
        return "*";
    }
    const slash = trimmed.indexOf("/");
    if (slash <= 0 || slash >= trimmed.length - 1) {
        return null;
    }
    const providerRaw = trimmed.slice(0, slash).trim();
    const modelRaw = trimmed.slice(slash + 1).trim();
    if (!providerRaw || !modelRaw) {
        return null;
    }
    const normalized = (0, model_selection_js_1.normalizeModelRef)(providerRaw, modelRaw);
    return `${normalized.provider}/${normalized.model}`;
}
function setPluginSubagentOverridePolicies(cfg) {
    const pluginSubagentPolicyState = getPluginSubagentPolicyState();
    const normalized = (0, config_state_js_1.normalizePluginsConfig)(cfg.plugins);
    const policies = {};
    for (const [pluginId, entry] of Object.entries(normalized.entries)) {
        const allowModelOverride = entry.subagent?.allowModelOverride === true;
        const hasConfiguredAllowlist = entry.subagent?.hasAllowedModelsConfig === true;
        const configuredAllowedModels = entry.subagent?.allowedModels ?? [];
        const allowedModels = new Set();
        let allowAnyModel = false;
        for (const modelRef of configuredAllowedModels) {
            const normalizedModelRef = normalizeAllowedModelRef(modelRef);
            if (!normalizedModelRef) {
                continue;
            }
            if (normalizedModelRef === "*") {
                allowAnyModel = true;
                continue;
            }
            allowedModels.add(normalizedModelRef);
        }
        if (!allowModelOverride &&
            !hasConfiguredAllowlist &&
            allowedModels.size === 0 &&
            !allowAnyModel) {
            continue;
        }
        policies[pluginId] = {
            allowModelOverride,
            allowAnyModel,
            hasConfiguredAllowlist,
            allowedModels,
        };
    }
    pluginSubagentPolicyState.policies = policies;
}
function authorizeFallbackModelOverride(params) {
    const pluginSubagentPolicyState = getPluginSubagentPolicyState();
    const pluginId = params.pluginId?.trim();
    if (!pluginId) {
        return {
            allowed: false,
            reason: "provider/model override requires plugin identity in fallback subagent runs.",
        };
    }
    const policy = pluginSubagentPolicyState.policies[pluginId];
    if (!policy?.allowModelOverride) {
        return {
            allowed: false,
            reason: `plugin "${pluginId}" is not trusted for fallback provider/model override requests. ` +
                "See https://docs.openclaw.ai/tools/plugin#runtime-helpers and search for: " +
                "plugins.entries.<id>.subagent.allowModelOverride",
        };
    }
    if (policy.allowAnyModel) {
        return { allowed: true };
    }
    if (policy.hasConfiguredAllowlist && policy.allowedModels.size === 0) {
        return {
            allowed: false,
            reason: `plugin "${pluginId}" configured subagent.allowedModels, but none of the entries normalized to a valid provider/model target.`,
        };
    }
    if (policy.allowedModels.size === 0) {
        return { allowed: true };
    }
    const requestedModelRef = resolveRequestedFallbackModelRef(params);
    if (!requestedModelRef) {
        return {
            allowed: false,
            reason: "fallback provider/model overrides that use an allowlist must resolve to a canonical provider/model target.",
        };
    }
    if (policy.allowedModels.has(requestedModelRef)) {
        return { allowed: true };
    }
    return {
        allowed: false,
        reason: `model override "${requestedModelRef}" is not allowlisted for plugin "${pluginId}".`,
    };
}
function resolveRequestedFallbackModelRef(params) {
    if (params.provider && params.model) {
        const normalizedRequest = (0, model_selection_js_1.normalizeModelRef)(params.provider, params.model);
        return `${normalizedRequest.provider}/${normalizedRequest.model}`;
    }
    const rawModel = params.model?.trim();
    if (!rawModel || !rawModel.includes("/")) {
        return null;
    }
    const parsed = (0, model_selection_js_1.parseModelRef)(rawModel, "");
    if (!parsed?.provider || !parsed.model) {
        return null;
    }
    return `${parsed.provider}/${parsed.model}`;
}
// ── Internal gateway dispatch for plugin runtime ────────────────────
function createSyntheticOperatorClient(params) {
    return {
        connect: {
            minProtocol: index_js_1.PROTOCOL_VERSION,
            maxProtocol: index_js_1.PROTOCOL_VERSION,
            client: {
                id: client_info_js_1.GATEWAY_CLIENT_IDS.GATEWAY_CLIENT,
                version: "internal",
                platform: "node",
                mode: client_info_js_1.GATEWAY_CLIENT_MODES.BACKEND,
            },
            role: "operator",
            scopes: params?.scopes ?? [method_scopes_js_1.WRITE_SCOPE],
        },
        internal: {
            allowModelOverride: params?.allowModelOverride === true,
        },
    };
}
function hasAdminScope(client) {
    const scopes = Array.isArray(client?.connect?.scopes) ? client.connect.scopes : [];
    return scopes.includes(method_scopes_js_1.ADMIN_SCOPE);
}
function canClientUseModelOverride(client) {
    return hasAdminScope(client) || client?.internal?.allowModelOverride === true;
}
async function dispatchGatewayMethod(method, params, options) {
    const scope = (0, gateway_request_scope_js_1.getPluginRuntimeGatewayRequestScope)();
    const context = scope?.context ?? getFallbackGatewayContext();
    const isWebchatConnect = scope?.isWebchatConnect ?? (() => false);
    if (!context) {
        throw new Error(`Plugin subagent dispatch requires a gateway request scope (method: ${method}). No scope set and no fallback context available.`);
    }
    let result;
    await (0, server_methods_js_1.handleGatewayRequest)({
        req: {
            type: "req",
            id: `plugin-subagent-${(0, node_crypto_1.randomUUID)()}`,
            method,
            params,
        },
        client: scope?.client ??
            createSyntheticOperatorClient({
                allowModelOverride: options?.allowSyntheticModelOverride === true,
                scopes: options?.syntheticScopes,
            }),
        isWebchatConnect,
        respond: (ok, payload, error) => {
            if (!result) {
                result = { ok, payload, error };
            }
        },
        context,
    });
    if (!result) {
        throw new Error(`Gateway method "${method}" completed without a response.`);
    }
    if (!result.ok) {
        throw new Error(result.error?.message ?? `Gateway method "${method}" failed.`);
    }
    return result.payload;
}
function createGatewaySubagentRuntime() {
    const getSessionMessages = async (params) => {
        const payload = await dispatchGatewayMethod("sessions.get", {
            key: params.sessionKey,
            ...(params.limit != null && { limit: params.limit }),
        });
        return { messages: Array.isArray(payload?.messages) ? payload.messages : [] };
    };
    return {
        async run(params) {
            const scope = (0, gateway_request_scope_js_1.getPluginRuntimeGatewayRequestScope)();
            const overrideRequested = Boolean(params.provider || params.model);
            const hasRequestScopeClient = Boolean(scope?.client);
            let allowOverride = hasRequestScopeClient && canClientUseModelOverride(scope?.client ?? null);
            let allowSyntheticModelOverride = false;
            if (overrideRequested && !allowOverride && !hasRequestScopeClient) {
                const fallbackAuth = authorizeFallbackModelOverride({
                    pluginId: scope?.pluginId,
                    provider: params.provider,
                    model: params.model,
                });
                if (!fallbackAuth.allowed) {
                    throw new Error(fallbackAuth.reason);
                }
                allowOverride = true;
                allowSyntheticModelOverride = true;
            }
            if (overrideRequested && !allowOverride) {
                throw new Error("provider/model override is not authorized for this plugin subagent run.");
            }
            const payload = await dispatchGatewayMethod("agent", {
                sessionKey: params.sessionKey,
                message: params.message,
                deliver: params.deliver ?? false,
                ...(allowOverride && params.provider && { provider: params.provider }),
                ...(allowOverride && params.model && { model: params.model }),
                ...(params.extraSystemPrompt && { extraSystemPrompt: params.extraSystemPrompt }),
                ...(params.lane && { lane: params.lane }),
                // The gateway `agent` schema requires `idempotencyKey: NonEmptyString`,
                // so fall back to a generated UUID when the caller omits it. Without
                // this, plugin subagent runs (for example memory-core dreaming
                // narrative) silently fail schema validation at the gateway.
                idempotencyKey: params.idempotencyKey || (0, node_crypto_1.randomUUID)(),
            }, {
                allowSyntheticModelOverride,
            });
            const runId = payload?.runId;
            if (typeof runId !== "string" || !runId) {
                throw new Error("Gateway agent method returned an invalid runId.");
            }
            return { runId };
        },
        async waitForRun(params) {
            const payload = await dispatchGatewayMethod("agent.wait", {
                runId: params.runId,
                ...(params.timeoutMs != null && { timeoutMs: params.timeoutMs }),
            });
            const status = payload?.status;
            if (status !== "ok" && status !== "error" && status !== "timeout") {
                throw new Error(`Gateway agent.wait returned unexpected status: ${status}`);
            }
            return {
                status,
                ...(typeof payload?.error === "string" && payload.error && { error: payload.error }),
            };
        },
        getSessionMessages,
        async getSession(params) {
            return getSessionMessages(params);
        },
        async deleteSession(params) {
            await dispatchGatewayMethod("sessions.delete", {
                key: params.sessionKey,
                deleteTranscript: params.deleteTranscript ?? true,
            });
        },
    };
}
// ── Plugin loading ──────────────────────────────────────────────────
function createGatewayPluginRegistrationLogger(params) {
    const logger = (0, load_context_js_1.createPluginRuntimeLoaderLogger)();
    if (params?.suppressInfoLogs !== true) {
        return logger;
    }
    return {
        ...logger,
        info: (_message) => undefined,
    };
}
function loadGatewayPlugins(params) {
    const activationAutoEnabled = params.activationSourceConfig !== undefined
        ? (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
            config: params.activationSourceConfig,
            env: process.env,
        })
        : undefined;
    const autoEnabled = params.activationSourceConfig !== undefined
        ? {
            config: params.cfg,
            changes: activationAutoEnabled?.changes ?? [],
            autoEnabledReasons: params.autoEnabledReasons ?? activationAutoEnabled?.autoEnabledReasons ?? {},
        }
        : params.autoEnabledReasons !== undefined
            ? {
                config: params.cfg,
                changes: [],
                autoEnabledReasons: params.autoEnabledReasons,
            }
            : (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
                config: params.cfg,
                env: process.env,
            });
    const resolvedConfig = autoEnabled.config;
    const pluginIds = params.pluginIds ??
        (0, channel_plugin_ids_js_1.resolveGatewayStartupPluginIds)({
            config: resolvedConfig,
            activationSourceConfig: params.activationSourceConfig,
            workspaceDir: params.workspaceDir,
            env: process.env,
        });
    if (pluginIds.length === 0) {
        const pluginRegistry = (0, registry_empty_js_1.createEmptyPluginRegistry)();
        (0, runtime_js_1.setActivePluginRegistry)(pluginRegistry, undefined, "gateway-bindable", params.workspaceDir);
        return {
            pluginRegistry,
            gatewayMethods: [...params.baseMethods],
        };
    }
    const pluginRegistry = (0, loader_js_1.loadOpenClawPlugins)({
        config: resolvedConfig,
        activationSourceConfig: params.activationSourceConfig ?? params.cfg,
        autoEnabledReasons: autoEnabled.autoEnabledReasons,
        workspaceDir: params.workspaceDir,
        onlyPluginIds: pluginIds,
        logger: createGatewayPluginRegistrationLogger({
            suppressInfoLogs: params.suppressPluginInfoLogs,
        }),
        coreGatewayHandlers: params.coreGatewayHandlers,
        runtimeOptions: {
            allowGatewaySubagentBinding: true,
        },
        preferSetupRuntimeForChannelPlugins: params.preferSetupRuntimeForChannelPlugins,
    });
    const pluginMethods = Object.keys(pluginRegistry.gatewayHandlers);
    const gatewayMethods = Array.from(new Set([...params.baseMethods, ...pluginMethods]));
    return { pluginRegistry, gatewayMethods };
}
