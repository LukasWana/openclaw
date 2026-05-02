"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectCoreConfigAssignments = collectCoreConfigAssignments;
const entry_capabilities_js_1 = require("../media-understanding/entry-capabilities.js");
const provider_capability_registry_js_1 = require("../media-understanding/provider-capability-registry.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const runtime_config_collectors_tts_js_1 = require("./runtime-config-collectors-tts.js");
const runtime_gateway_auth_surfaces_js_1 = require("./runtime-gateway-auth-surfaces.js");
const runtime_shared_js_1 = require("./runtime-shared.js");
const shared_js_1 = require("./shared.js");
function collectModelProviderAssignments(params) {
    for (const [providerId, provider] of Object.entries(params.providers)) {
        const providerIsActive = provider.enabled !== false;
        (0, runtime_shared_js_1.collectSecretInputAssignment)({
            value: provider.apiKey,
            path: `models.providers.${providerId}.apiKey`,
            expected: "string",
            defaults: params.defaults,
            context: params.context,
            active: providerIsActive,
            inactiveReason: "provider is disabled.",
            apply: (value) => {
                provider.apiKey = value;
            },
        });
        const headers = (0, shared_js_1.isRecord)(provider.headers) ? provider.headers : undefined;
        if (headers) {
            for (const [headerKey, headerValue] of Object.entries(headers)) {
                (0, runtime_shared_js_1.collectSecretInputAssignment)({
                    value: headerValue,
                    path: `models.providers.${providerId}.headers.${headerKey}`,
                    expected: "string",
                    defaults: params.defaults,
                    context: params.context,
                    active: providerIsActive,
                    inactiveReason: "provider is disabled.",
                    apply: (value) => {
                        headers[headerKey] = value;
                    },
                });
            }
        }
        const request = (0, shared_js_1.isRecord)(provider.request) ? provider.request : undefined;
        if (request) {
            collectProviderRequestAssignments({
                request,
                pathPrefix: `models.providers.${providerId}.request`,
                defaults: params.defaults,
                context: params.context,
                active: providerIsActive,
                inactiveReason: "provider is disabled.",
                collectTransportSecrets: true,
            });
        }
    }
}
function collectSkillAssignments(params) {
    for (const [skillKey, entry] of Object.entries(params.entries)) {
        (0, runtime_shared_js_1.collectSecretInputAssignment)({
            value: entry.apiKey,
            path: `skills.entries.${skillKey}.apiKey`,
            expected: "string",
            defaults: params.defaults,
            context: params.context,
            active: entry.enabled !== false,
            inactiveReason: "skill entry is disabled.",
            apply: (value) => {
                entry.apiKey = value;
            },
        });
    }
}
function collectAgentMemorySearchAssignments(params) {
    const agents = params.config.agents;
    if (!(0, shared_js_1.isRecord)(agents)) {
        return;
    }
    const defaultsConfig = (0, shared_js_1.isRecord)(agents.defaults) ? agents.defaults : undefined;
    const defaultsMemorySearch = (0, shared_js_1.isRecord)(defaultsConfig?.memorySearch)
        ? defaultsConfig.memorySearch
        : undefined;
    const defaultsEnabled = defaultsMemorySearch?.enabled !== false;
    const list = Array.isArray(agents.list) ? agents.list : [];
    let hasEnabledAgentWithoutOverride = false;
    for (const rawAgent of list) {
        if (!(0, shared_js_1.isRecord)(rawAgent)) {
            continue;
        }
        if (rawAgent.enabled === false) {
            continue;
        }
        const memorySearch = (0, shared_js_1.isRecord)(rawAgent.memorySearch) ? rawAgent.memorySearch : undefined;
        if (memorySearch?.enabled === false) {
            continue;
        }
        if (!memorySearch || !Object.prototype.hasOwnProperty.call(memorySearch, "remote")) {
            hasEnabledAgentWithoutOverride = true;
            continue;
        }
        const remote = (0, shared_js_1.isRecord)(memorySearch.remote) ? memorySearch.remote : undefined;
        if (!remote || !Object.prototype.hasOwnProperty.call(remote, "apiKey")) {
            hasEnabledAgentWithoutOverride = true;
            continue;
        }
    }
    if (defaultsMemorySearch && (0, shared_js_1.isRecord)(defaultsMemorySearch.remote)) {
        const remote = defaultsMemorySearch.remote;
        (0, runtime_shared_js_1.collectSecretInputAssignment)({
            value: remote.apiKey,
            path: "agents.defaults.memorySearch.remote.apiKey",
            expected: "string",
            defaults: params.defaults,
            context: params.context,
            active: defaultsEnabled && (hasEnabledAgentWithoutOverride || list.length === 0),
            inactiveReason: hasEnabledAgentWithoutOverride
                ? undefined
                : "all enabled agents override memorySearch.remote.apiKey.",
            apply: (value) => {
                remote.apiKey = value;
            },
        });
    }
    list.forEach((rawAgent, index) => {
        if (!(0, shared_js_1.isRecord)(rawAgent)) {
            return;
        }
        const memorySearch = (0, shared_js_1.isRecord)(rawAgent.memorySearch) ? rawAgent.memorySearch : undefined;
        if (!memorySearch) {
            return;
        }
        const remote = (0, shared_js_1.isRecord)(memorySearch.remote) ? memorySearch.remote : undefined;
        if (!remote || !Object.prototype.hasOwnProperty.call(remote, "apiKey")) {
            return;
        }
        const enabled = rawAgent.enabled !== false && memorySearch.enabled !== false;
        (0, runtime_shared_js_1.collectSecretInputAssignment)({
            value: remote.apiKey,
            path: `agents.list.${index}.memorySearch.remote.apiKey`,
            expected: "string",
            defaults: params.defaults,
            context: params.context,
            active: enabled,
            inactiveReason: "agent or memorySearch override is disabled.",
            apply: (value) => {
                remote.apiKey = value;
            },
        });
    });
}
function collectTalkAssignments(params) {
    const talk = params.config.talk;
    if (!(0, shared_js_1.isRecord)(talk)) {
        return;
    }
    (0, runtime_shared_js_1.collectSecretInputAssignment)({
        value: talk.apiKey,
        path: "talk.apiKey",
        expected: "string",
        defaults: params.defaults,
        context: params.context,
        apply: (value) => {
            talk.apiKey = value;
        },
    });
    const providers = talk.providers;
    if (!(0, shared_js_1.isRecord)(providers)) {
        return;
    }
    for (const [providerId, providerConfig] of Object.entries(providers)) {
        if (!(0, shared_js_1.isRecord)(providerConfig)) {
            continue;
        }
        (0, runtime_shared_js_1.collectSecretInputAssignment)({
            value: providerConfig.apiKey,
            path: `talk.providers.${providerId}.apiKey`,
            expected: "string",
            defaults: params.defaults,
            context: params.context,
            apply: (value) => {
                providerConfig.apiKey = value;
            },
        });
    }
}
function collectGatewayAssignments(params) {
    const gateway = params.config.gateway;
    if (!(0, shared_js_1.isRecord)(gateway)) {
        return;
    }
    const auth = (0, shared_js_1.isRecord)(gateway.auth) ? gateway.auth : undefined;
    const remote = (0, shared_js_1.isRecord)(gateway.remote) ? gateway.remote : undefined;
    const gatewaySurfaceStates = (0, runtime_gateway_auth_surfaces_js_1.evaluateGatewayAuthSurfaceStates)({
        config: params.config,
        env: params.context.env,
        defaults: params.defaults,
    });
    if (auth) {
        (0, runtime_shared_js_1.collectSecretInputAssignment)({
            value: auth.token,
            path: "gateway.auth.token",
            expected: "string",
            defaults: params.defaults,
            context: params.context,
            active: gatewaySurfaceStates["gateway.auth.token"].active,
            inactiveReason: gatewaySurfaceStates["gateway.auth.token"].reason,
            apply: (value) => {
                auth.token = value;
            },
        });
        (0, runtime_shared_js_1.collectSecretInputAssignment)({
            value: auth.password,
            path: "gateway.auth.password",
            expected: "string",
            defaults: params.defaults,
            context: params.context,
            active: gatewaySurfaceStates["gateway.auth.password"].active,
            inactiveReason: gatewaySurfaceStates["gateway.auth.password"].reason,
            apply: (value) => {
                auth.password = value;
            },
        });
    }
    if (remote) {
        (0, runtime_shared_js_1.collectSecretInputAssignment)({
            value: remote.token,
            path: "gateway.remote.token",
            expected: "string",
            defaults: params.defaults,
            context: params.context,
            active: gatewaySurfaceStates["gateway.remote.token"].active,
            inactiveReason: gatewaySurfaceStates["gateway.remote.token"].reason,
            apply: (value) => {
                remote.token = value;
            },
        });
        (0, runtime_shared_js_1.collectSecretInputAssignment)({
            value: remote.password,
            path: "gateway.remote.password",
            expected: "string",
            defaults: params.defaults,
            context: params.context,
            active: gatewaySurfaceStates["gateway.remote.password"].active,
            inactiveReason: gatewaySurfaceStates["gateway.remote.password"].reason,
            apply: (value) => {
                remote.password = value;
            },
        });
    }
}
function collectProviderRequestAssignments(params) {
    const headers = (0, shared_js_1.isRecord)(params.request.headers) ? params.request.headers : undefined;
    if (headers) {
        for (const [headerKey, headerValue] of Object.entries(headers)) {
            (0, runtime_shared_js_1.collectSecretInputAssignment)({
                value: headerValue,
                path: `${params.pathPrefix}.headers.${headerKey}`,
                expected: "string",
                defaults: params.defaults,
                context: params.context,
                active: params.active,
                inactiveReason: params.inactiveReason,
                apply: (value) => {
                    headers[headerKey] = value;
                },
            });
        }
    }
    const auth = (0, shared_js_1.isRecord)(params.request.auth) ? params.request.auth : undefined;
    if (auth) {
        (0, runtime_shared_js_1.collectSecretInputAssignment)({
            value: auth.token,
            path: `${params.pathPrefix}.auth.token`,
            expected: "string",
            defaults: params.defaults,
            context: params.context,
            active: params.active,
            inactiveReason: params.inactiveReason,
            apply: (value) => {
                auth.token = value;
            },
        });
        (0, runtime_shared_js_1.collectSecretInputAssignment)({
            value: auth.value,
            path: `${params.pathPrefix}.auth.value`,
            expected: "string",
            defaults: params.defaults,
            context: params.context,
            active: params.active,
            inactiveReason: params.inactiveReason,
            apply: (value) => {
                auth.value = value;
            },
        });
    }
    const collectTlsAssignments = (tls, pathPrefix) => {
        if (!tls) {
            return;
        }
        for (const key of ["ca", "cert", "key", "passphrase"]) {
            (0, runtime_shared_js_1.collectSecretInputAssignment)({
                value: tls[key],
                path: `${pathPrefix}.${key}`,
                expected: "string",
                defaults: params.defaults,
                context: params.context,
                active: params.active,
                inactiveReason: params.inactiveReason,
                apply: (value) => {
                    tls[key] = value;
                },
            });
        }
    };
    if (params.collectTransportSecrets !== false) {
        collectTlsAssignments((0, shared_js_1.isRecord)(params.request.tls) ? params.request.tls : undefined, `${params.pathPrefix}.tls`);
        const proxy = (0, shared_js_1.isRecord)(params.request.proxy) ? params.request.proxy : undefined;
        collectTlsAssignments((0, shared_js_1.isRecord)(proxy?.tls) ? proxy.tls : undefined, `${params.pathPrefix}.proxy.tls`);
    }
}
function collectMediaRequestAssignments(params) {
    const tools = (0, shared_js_1.isRecord)(params.config.tools) ? params.config.tools : undefined;
    const media = (0, shared_js_1.isRecord)(tools?.media) ? tools.media : undefined;
    if (!media) {
        return;
    }
    let providerRegistry;
    const getProviderRegistry = () => {
        providerRegistry ?? (providerRegistry = (0, provider_capability_registry_js_1.buildMediaUnderstandingCapabilityRegistry)(params.config));
        return providerRegistry;
    };
    const capabilityKeys = ["audio", "image", "video"];
    const isCapabilityEnabled = (capability) => ((0, shared_js_1.isRecord)(media[capability]) ? media[capability] : undefined)?.enabled !== false;
    const collectModelAssignments = (models, pathPrefix, resolveActivity) => {
        if (!Array.isArray(models)) {
            return;
        }
        models.forEach((rawModel, index) => {
            if (!(0, shared_js_1.isRecord)(rawModel) || !(0, shared_js_1.isRecord)(rawModel.request)) {
                return;
            }
            const { active, inactiveReason } = resolveActivity(rawModel);
            collectProviderRequestAssignments({
                request: rawModel.request,
                pathPrefix: `${pathPrefix}.${index}.request`,
                defaults: params.defaults,
                context: params.context,
                active,
                inactiveReason,
            });
        });
    };
    collectModelAssignments(media.models, "tools.media.models", (rawModel) => {
        const entry = rawModel;
        const configuredCapabilities = (0, entry_capabilities_js_1.resolveConfiguredMediaEntryCapabilities)(entry);
        const capabilities = configuredCapabilities ??
            (0, entry_capabilities_js_1.resolveEffectiveMediaEntryCapabilities)({
                entry,
                source: "shared",
                providerRegistry: getProviderRegistry(),
            });
        if (!capabilities || capabilities.length === 0) {
            return {
                active: false,
                inactiveReason: "shared media model does not declare capabilities and none could be inferred from its provider.",
            };
        }
        return {
            active: capabilities.some((capability) => isCapabilityEnabled(capability)),
            inactiveReason: `all configured media capabilities for this shared model are disabled: ${capabilities.join(", ")}.`,
        };
    });
    for (const capability of capabilityKeys) {
        const section = (0, shared_js_1.isRecord)(media[capability]) ? media[capability] : undefined;
        const active = isCapabilityEnabled(capability);
        const inactiveReason = `${capability} media understanding is disabled.`;
        if (section && (0, shared_js_1.isRecord)(section.request)) {
            collectProviderRequestAssignments({
                request: section.request,
                pathPrefix: `tools.media.${capability}.request`,
                defaults: params.defaults,
                context: params.context,
                active,
                inactiveReason,
            });
        }
        collectModelAssignments(section?.models, `tools.media.${capability}.models`, (rawModel) => ({
            active: active &&
                (() => {
                    const entry = rawModel;
                    const configuredCapabilities = (0, entry_capabilities_js_1.resolveConfiguredMediaEntryCapabilities)(entry);
                    return configuredCapabilities ? configuredCapabilities.includes(capability) : true;
                })(),
            inactiveReason: active
                ? `${capability} media model is filtered out by its configured capabilities.`
                : inactiveReason,
        }));
    }
}
function collectMessagesTtsAssignments(params) {
    const messages = params.config.messages;
    if (!(0, shared_js_1.isRecord)(messages) || !(0, shared_js_1.isRecord)(messages.tts)) {
        return;
    }
    (0, runtime_config_collectors_tts_js_1.collectTtsApiKeyAssignments)({
        tts: messages.tts,
        pathPrefix: "messages.tts",
        defaults: params.defaults,
        context: params.context,
    });
}
function collectCronAssignments(params) {
    const cron = params.config.cron;
    if (!(0, shared_js_1.isRecord)(cron)) {
        return;
    }
    (0, runtime_shared_js_1.collectSecretInputAssignment)({
        value: cron.webhookToken,
        path: "cron.webhookToken",
        expected: "string",
        defaults: params.defaults,
        context: params.context,
        apply: (value) => {
            cron.webhookToken = value;
        },
    });
}
function collectSandboxSshAssignments(params) {
    const agents = (0, shared_js_1.isRecord)(params.config.agents) ? params.config.agents : undefined;
    if (!agents) {
        return;
    }
    const defaultsAgent = (0, shared_js_1.isRecord)(agents.defaults) ? agents.defaults : undefined;
    const defaultsSandbox = (0, shared_js_1.isRecord)(defaultsAgent?.sandbox) ? defaultsAgent.sandbox : undefined;
    const defaultsSsh = (0, shared_js_1.isRecord)(defaultsSandbox?.ssh)
        ? defaultsSandbox.ssh
        : undefined;
    const defaultsBackend = typeof defaultsSandbox?.backend === "string" ? defaultsSandbox.backend : undefined;
    const defaultsMode = typeof defaultsSandbox?.mode === "string" ? defaultsSandbox.mode : undefined;
    const inheritedDefaultsUsage = {
        identityData: false,
        certificateData: false,
        knownHostsData: false,
    };
    const list = Array.isArray(agents.list) ? agents.list : [];
    list.forEach((rawAgent, index) => {
        const agentRecord = (0, shared_js_1.isRecord)(rawAgent) ? rawAgent : null;
        if (!agentRecord || agentRecord.enabled === false) {
            return;
        }
        const sandbox = (0, shared_js_1.isRecord)(agentRecord.sandbox) ? agentRecord.sandbox : undefined;
        const ssh = (0, shared_js_1.isRecord)(sandbox?.ssh) ? sandbox.ssh : undefined;
        const effectiveBackend = (typeof sandbox?.backend === "string" ? sandbox.backend : undefined) ??
            defaultsBackend ??
            "docker";
        const effectiveMode = (typeof sandbox?.mode === "string" ? sandbox.mode : undefined) ?? defaultsMode ?? "off";
        const active = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(effectiveBackend) === "ssh" && effectiveMode !== "off";
        for (const key of ["identityData", "certificateData", "knownHostsData"]) {
            if (ssh && Object.prototype.hasOwnProperty.call(ssh, key)) {
                (0, runtime_shared_js_1.collectSecretInputAssignment)({
                    value: ssh[key],
                    path: `agents.list.${index}.sandbox.ssh.${key}`,
                    expected: "string",
                    defaults: params.defaults,
                    context: params.context,
                    active,
                    inactiveReason: "sandbox SSH backend is not active for this agent.",
                    apply: (value) => {
                        ssh[key] = value;
                    },
                });
            }
            else if (active) {
                inheritedDefaultsUsage[key] = true;
            }
        }
    });
    if (!defaultsSsh) {
        return;
    }
    const defaultsActive = ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(defaultsBackend) === "ssh" && defaultsMode !== "off") ||
        inheritedDefaultsUsage.identityData ||
        inheritedDefaultsUsage.certificateData ||
        inheritedDefaultsUsage.knownHostsData;
    for (const key of ["identityData", "certificateData", "knownHostsData"]) {
        (0, runtime_shared_js_1.collectSecretInputAssignment)({
            value: defaultsSsh[key],
            path: `agents.defaults.sandbox.ssh.${key}`,
            expected: "string",
            defaults: params.defaults,
            context: params.context,
            active: defaultsActive || inheritedDefaultsUsage[key],
            inactiveReason: "sandbox SSH backend is not active.",
            apply: (value) => {
                defaultsSsh[key] = value;
            },
        });
    }
}
function collectCoreConfigAssignments(params) {
    const providers = params.config.models?.providers;
    if (providers) {
        collectModelProviderAssignments({
            providers,
            defaults: params.defaults,
            context: params.context,
        });
    }
    const skillEntries = params.config.skills?.entries;
    if (skillEntries) {
        collectSkillAssignments({
            entries: skillEntries,
            defaults: params.defaults,
            context: params.context,
        });
    }
    collectAgentMemorySearchAssignments(params);
    collectTalkAssignments(params);
    collectGatewayAssignments(params);
    collectSandboxSshAssignments(params);
    collectMessagesTtsAssignments(params);
    collectCronAssignments(params);
    collectMediaRequestAssignments(params);
}
