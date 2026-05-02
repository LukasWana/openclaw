"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createEmptyPluginRegistry = void 0;
exports.createPluginRegistry = createPluginRegistry;
const node_path_1 = __importDefault(require("node:path"));
const registry_js_1 = require("../agents/harness/registry.js");
const registry_js_2 = require("../context-engine/registry.js");
const internal_hooks_js_1 = require("../hooks/internal-hooks.js");
const node_commands_js_1 = require("../infra/node-commands.js");
const gateway_method_policy_js_1 = require("../shared/gateway-method-policy.js");
const global_singleton_js_1 = require("../shared/global-singleton.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const api_builder_js_1 = require("./api-builder.js");
const channel_validation_js_1 = require("./channel-validation.js");
const command_registration_js_1 = require("./command-registration.js");
const command_registry_state_js_1 = require("./command-registry-state.js");
const compaction_provider_js_1 = require("./compaction-provider.js");
const http_path_js_1 = require("./http-path.js");
const http_route_overlap_js_1 = require("./http-route-overlap.js");
const interactive_registry_js_1 = require("./interactive-registry.js");
const memory_embedding_providers_js_1 = require("./memory-embedding-providers.js");
const memory_state_js_1 = require("./memory-state.js");
const provider_validation_js_1 = require("./provider-validation.js");
const registry_empty_js_1 = require("./registry-empty.js");
const gateway_request_scope_js_1 = require("./runtime/gateway-request-scope.js");
const slots_js_1 = require("./slots.js");
const types_js_1 = require("./types.js");
const constrainLegacyPromptInjectionHook = (handler) => {
    return (event, ctx) => {
        const result = handler(event, ctx);
        if (result && typeof result === "object" && "then" in result) {
            return Promise.resolve(result).then((resolved) => (0, types_js_1.stripPromptMutationFieldsFromLegacyHookResult)(resolved));
        }
        return (0, types_js_1.stripPromptMutationFieldsFromLegacyHookResult)(result);
    };
};
var registry_empty_js_2 = require("./registry-empty.js");
Object.defineProperty(exports, "createEmptyPluginRegistry", { enumerable: true, get: function () { return registry_empty_js_2.createEmptyPluginRegistry; } });
const ACTIVE_PLUGIN_HOOK_REGISTRATIONS_KEY = Symbol.for("openclaw.activePluginHookRegistrations");
const activePluginHookRegistrations = (0, global_singleton_js_1.resolveGlobalSingleton)(ACTIVE_PLUGIN_HOOK_REGISTRATIONS_KEY, () => new Map());
function createPluginRegistry(registryParams) {
    const registry = (0, registry_empty_js_1.createEmptyPluginRegistry)();
    const coreGatewayMethods = new Set(Object.keys(registryParams.coreGatewayHandlers ?? {}));
    const pluginHookRollback = new Map();
    const pushDiagnostic = (diag) => {
        registry.diagnostics.push(diag);
    };
    const registerTool = (record, tool, opts) => {
        const names = opts?.names ?? (opts?.name ? [opts.name] : []);
        const optional = opts?.optional === true;
        const factory = typeof tool === "function" ? tool : (_ctx) => tool;
        if (typeof tool !== "function") {
            names.push(tool.name);
        }
        const normalized = names.map((name) => name.trim()).filter(Boolean);
        if (normalized.length > 0) {
            record.toolNames.push(...normalized);
        }
        registry.tools.push({
            pluginId: record.id,
            pluginName: record.name,
            factory,
            names: normalized,
            optional,
            source: record.source,
            rootDir: record.rootDir,
        });
    };
    const registerHook = (record, events, handler, opts, config) => {
        const eventList = Array.isArray(events) ? events : [events];
        const normalizedEvents = eventList.map((event) => event.trim()).filter(Boolean);
        const entry = opts?.entry ?? null;
        const name = entry?.hook.name ?? opts?.name?.trim();
        if (!name) {
            pushDiagnostic({
                level: "warn",
                pluginId: record.id,
                source: record.source,
                message: "hook registration missing name",
            });
            return;
        }
        const existingHook = registry.hooks.find((entry) => entry.entry.hook.name === name);
        if (existingHook) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: `hook already registered: ${name} (${existingHook.pluginId})`,
            });
            return;
        }
        const description = entry?.hook.description ?? opts?.description ?? "";
        const hookEntry = entry
            ? {
                ...entry,
                hook: {
                    ...entry.hook,
                    name,
                    description,
                    source: "openclaw-plugin",
                    pluginId: record.id,
                },
                metadata: {
                    ...entry.metadata,
                    events: normalizedEvents,
                },
            }
            : {
                hook: {
                    name,
                    description,
                    source: "openclaw-plugin",
                    pluginId: record.id,
                    filePath: record.source,
                    baseDir: node_path_1.default.dirname(record.source),
                    handlerPath: record.source,
                },
                frontmatter: {},
                metadata: { events: normalizedEvents },
                invocation: { enabled: true },
            };
        record.hookNames.push(name);
        registry.hooks.push({
            pluginId: record.id,
            entry: hookEntry,
            events: normalizedEvents,
            source: record.source,
        });
        const hookSystemEnabled = config?.hooks?.internal?.enabled !== false;
        if (!registryParams.activateGlobalSideEffects ||
            !hookSystemEnabled ||
            opts?.register === false) {
            return;
        }
        const previousRegistrations = activePluginHookRegistrations.get(name) ?? [];
        for (const registration of previousRegistrations) {
            (0, internal_hooks_js_1.unregisterInternalHook)(registration.event, registration.handler);
        }
        const nextRegistrations = [];
        for (const event of normalizedEvents) {
            (0, internal_hooks_js_1.registerInternalHook)(event, handler);
            nextRegistrations.push({ event, handler });
        }
        activePluginHookRegistrations.set(name, nextRegistrations);
        const rollbackEntries = pluginHookRollback.get(record.id) ?? [];
        rollbackEntries.push({
            name,
            previousRegistrations: [...previousRegistrations],
        });
        pluginHookRollback.set(record.id, rollbackEntries);
    };
    const registerGatewayMethod = (record, method, handler, opts) => {
        const trimmed = method.trim();
        if (!trimmed) {
            return;
        }
        if (coreGatewayMethods.has(trimmed) || registry.gatewayHandlers[trimmed]) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: `gateway method already registered: ${trimmed}`,
            });
            return;
        }
        registry.gatewayHandlers[trimmed] = handler;
        const normalizedScope = (0, gateway_method_policy_js_1.normalizePluginGatewayMethodScope)(trimmed, opts?.scope);
        if (normalizedScope.coercedToReservedAdmin) {
            pushDiagnostic({
                level: "warn",
                pluginId: record.id,
                source: record.source,
                message: `gateway method scope coerced to operator.admin for reserved core namespace: ${trimmed}`,
            });
        }
        const effectiveScope = normalizedScope.scope;
        if (effectiveScope) {
            registry.gatewayMethodScopes ?? (registry.gatewayMethodScopes = {});
            registry.gatewayMethodScopes[trimmed] = effectiveScope;
        }
        record.gatewayMethods.push(trimmed);
    };
    const describeHttpRouteOwner = (entry) => {
        const plugin = (0, string_coerce_js_1.normalizeOptionalString)(entry.pluginId) || "unknown-plugin";
        const source = (0, string_coerce_js_1.normalizeOptionalString)(entry.source) || "unknown-source";
        return `${plugin} (${source})`;
    };
    const registerHttpRoute = (record, params) => {
        const normalizedPath = (0, http_path_js_1.normalizePluginHttpPath)(params.path);
        if (!normalizedPath) {
            pushDiagnostic({
                level: "warn",
                pluginId: record.id,
                source: record.source,
                message: "http route registration missing path",
            });
            return;
        }
        if (params.auth !== "gateway" && params.auth !== "plugin") {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: `http route registration missing or invalid auth: ${normalizedPath}`,
            });
            return;
        }
        const match = params.match ?? "exact";
        const overlappingRoute = (0, http_route_overlap_js_1.findOverlappingPluginHttpRoute)(registry.httpRoutes, {
            path: normalizedPath,
            match,
        });
        if (overlappingRoute && overlappingRoute.auth !== params.auth) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: `http route overlap rejected: ${normalizedPath} (${match}, ${params.auth}) ` +
                    `overlaps ${overlappingRoute.path} (${overlappingRoute.match}, ${overlappingRoute.auth}) ` +
                    `owned by ${describeHttpRouteOwner(overlappingRoute)}`,
            });
            return;
        }
        const existingIndex = registry.httpRoutes.findIndex((entry) => entry.path === normalizedPath && entry.match === match);
        if (existingIndex >= 0) {
            const existing = registry.httpRoutes[existingIndex];
            if (!existing) {
                return;
            }
            if (!params.replaceExisting) {
                pushDiagnostic({
                    level: "error",
                    pluginId: record.id,
                    source: record.source,
                    message: `http route already registered: ${normalizedPath} (${match}) by ${describeHttpRouteOwner(existing)}`,
                });
                return;
            }
            if (existing.pluginId && existing.pluginId !== record.id) {
                pushDiagnostic({
                    level: "error",
                    pluginId: record.id,
                    source: record.source,
                    message: `http route replacement rejected: ${normalizedPath} (${match}) owned by ${describeHttpRouteOwner(existing)}`,
                });
                return;
            }
            registry.httpRoutes[existingIndex] = {
                pluginId: record.id,
                path: normalizedPath,
                handler: params.handler,
                auth: params.auth,
                match,
                ...(params.gatewayRuntimeScopeSurface
                    ? { gatewayRuntimeScopeSurface: params.gatewayRuntimeScopeSurface }
                    : {}),
                source: record.source,
            };
            return;
        }
        record.httpRoutes += 1;
        registry.httpRoutes.push({
            pluginId: record.id,
            path: normalizedPath,
            handler: params.handler,
            auth: params.auth,
            match,
            ...(params.gatewayRuntimeScopeSurface
                ? { gatewayRuntimeScopeSurface: params.gatewayRuntimeScopeSurface }
                : {}),
            source: record.source,
        });
    };
    const registerChannel = (record, registration, mode = "full") => {
        const normalized = typeof registration.plugin === "object"
            ? registration
            : { plugin: registration };
        const plugin = (0, channel_validation_js_1.normalizeRegisteredChannelPlugin)({
            pluginId: record.id,
            source: record.source,
            plugin: normalized.plugin,
            pushDiagnostic,
        });
        if (!plugin) {
            return;
        }
        const id = plugin.id;
        const existingRuntime = registry.channels.find((entry) => entry.plugin.id === id);
        if (mode !== "setup-only" && existingRuntime) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: `channel already registered: ${id} (${existingRuntime.pluginId})`,
            });
            return;
        }
        const existingSetup = registry.channelSetups.find((entry) => entry.plugin.id === id);
        if (existingSetup) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: `channel setup already registered: ${id} (${existingSetup.pluginId})`,
            });
            return;
        }
        record.channelIds.push(id);
        registry.channelSetups.push({
            pluginId: record.id,
            pluginName: record.name,
            plugin,
            source: record.source,
            enabled: record.enabled,
            rootDir: record.rootDir,
        });
        if (mode === "setup-only") {
            return;
        }
        registry.channels.push({
            pluginId: record.id,
            pluginName: record.name,
            plugin,
            source: record.source,
            rootDir: record.rootDir,
        });
    };
    const registerProvider = (record, provider) => {
        const normalizedProvider = (0, provider_validation_js_1.normalizeRegisteredProvider)({
            pluginId: record.id,
            source: record.source,
            provider,
            pushDiagnostic,
        });
        if (!normalizedProvider) {
            return;
        }
        const id = normalizedProvider.id;
        const existing = registry.providers.find((entry) => entry.provider.id === id);
        if (existing) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: `provider already registered: ${id} (${existing.pluginId})`,
            });
            return;
        }
        record.providerIds.push(id);
        registry.providers.push({
            pluginId: record.id,
            pluginName: record.name,
            provider: normalizedProvider,
            source: record.source,
            rootDir: record.rootDir,
        });
    };
    const registerAgentHarness = (record, harness) => {
        const id = harness.id.trim();
        if (!id) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: "agent harness registration missing id",
            });
            return;
        }
        const existing = registryParams.activateGlobalSideEffects === false
            ? registry.agentHarnesses.find((entry) => entry.harness.id === id)
            : (0, registry_js_1.getRegisteredAgentHarness)(id);
        if (existing) {
            const ownerPluginId = "ownerPluginId" in existing
                ? existing.ownerPluginId
                : "pluginId" in existing
                    ? existing.pluginId
                    : undefined;
            const ownerDetail = ownerPluginId ? ` (owner: ${ownerPluginId})` : "";
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: `agent harness already registered: ${id}${ownerDetail}`,
            });
            return;
        }
        const normalizedHarness = {
            ...harness,
            id,
            pluginId: harness.pluginId ?? record.id,
        };
        if (registryParams.activateGlobalSideEffects !== false) {
            (0, registry_js_1.registerAgentHarness)(normalizedHarness, { ownerPluginId: record.id });
        }
        record.agentHarnessIds.push(id);
        registry.agentHarnesses.push({
            pluginId: record.id,
            pluginName: record.name,
            harness: normalizedHarness,
            source: record.source,
            rootDir: record.rootDir,
        });
    };
    const registerCliBackend = (record, backend) => {
        const id = backend.id.trim();
        if (!id) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: "cli backend registration missing id",
            });
            return;
        }
        const existing = (registry.cliBackends ?? []).find((entry) => entry.backend.id === id);
        if (existing) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: `cli backend already registered: ${id} (${existing.pluginId})`,
            });
            return;
        }
        (registry.cliBackends ?? (registry.cliBackends = [])).push({
            pluginId: record.id,
            pluginName: record.name,
            backend: {
                ...backend,
                id,
            },
            source: record.source,
            rootDir: record.rootDir,
        });
        record.cliBackendIds.push(id);
    };
    const registerTextTransforms = (record, transforms) => {
        if ((!transforms.input || transforms.input.length === 0) &&
            (!transforms.output || transforms.output.length === 0)) {
            pushDiagnostic({
                level: "warn",
                pluginId: record.id,
                source: record.source,
                message: "text transform registration has no input or output replacements",
            });
            return;
        }
        registry.textTransforms.push({
            pluginId: record.id,
            pluginName: record.name,
            transforms,
            source: record.source,
            rootDir: record.rootDir,
        });
    };
    const registerUniqueProviderLike = (params) => {
        const id = params.provider.id.trim();
        const { record, kindLabel } = params;
        const missingLabel = `${kindLabel} registration missing id`;
        const duplicateLabel = `${kindLabel} already registered: ${id}`;
        if (!id) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: missingLabel,
            });
            return;
        }
        const existing = params.registrations.find((entry) => entry.provider.id === id);
        if (existing) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: `${duplicateLabel} (${existing.pluginId})`,
            });
            return;
        }
        params.ownedIds.push(id);
        params.registrations.push({
            pluginId: record.id,
            pluginName: record.name,
            provider: params.provider,
            source: record.source,
            rootDir: record.rootDir,
        });
    };
    const registerSpeechProvider = (record, provider) => {
        registerUniqueProviderLike({
            record,
            provider,
            kindLabel: "speech provider",
            registrations: registry.speechProviders,
            ownedIds: record.speechProviderIds,
        });
    };
    const registerRealtimeTranscriptionProvider = (record, provider) => {
        registerUniqueProviderLike({
            record,
            provider,
            kindLabel: "realtime transcription provider",
            registrations: registry.realtimeTranscriptionProviders,
            ownedIds: record.realtimeTranscriptionProviderIds,
        });
    };
    const registerRealtimeVoiceProvider = (record, provider) => {
        registerUniqueProviderLike({
            record,
            provider,
            kindLabel: "realtime voice provider",
            registrations: registry.realtimeVoiceProviders,
            ownedIds: record.realtimeVoiceProviderIds,
        });
    };
    const registerMediaUnderstandingProvider = (record, provider) => {
        registerUniqueProviderLike({
            record,
            provider,
            kindLabel: "media provider",
            registrations: registry.mediaUnderstandingProviders,
            ownedIds: record.mediaUnderstandingProviderIds,
        });
    };
    const registerImageGenerationProvider = (record, provider) => {
        registerUniqueProviderLike({
            record,
            provider,
            kindLabel: "image-generation provider",
            registrations: registry.imageGenerationProviders,
            ownedIds: record.imageGenerationProviderIds,
        });
    };
    const registerVideoGenerationProvider = (record, provider) => {
        registerUniqueProviderLike({
            record,
            provider,
            kindLabel: "video-generation provider",
            registrations: registry.videoGenerationProviders,
            ownedIds: record.videoGenerationProviderIds,
        });
    };
    const registerMusicGenerationProvider = (record, provider) => {
        registerUniqueProviderLike({
            record,
            provider,
            kindLabel: "music-generation provider",
            registrations: registry.musicGenerationProviders,
            ownedIds: record.musicGenerationProviderIds,
        });
    };
    const registerWebFetchProvider = (record, provider) => {
        registerUniqueProviderLike({
            record,
            provider,
            kindLabel: "web fetch provider",
            registrations: registry.webFetchProviders,
            ownedIds: record.webFetchProviderIds,
        });
    };
    const registerWebSearchProvider = (record, provider) => {
        registerUniqueProviderLike({
            record,
            provider,
            kindLabel: "web search provider",
            registrations: registry.webSearchProviders,
            ownedIds: record.webSearchProviderIds,
        });
    };
    const registerCli = (record, registrar, opts) => {
        const descriptors = (opts?.descriptors ?? [])
            .map((descriptor) => ({
            name: descriptor.name.trim(),
            description: descriptor.description.trim(),
            hasSubcommands: descriptor.hasSubcommands,
        }))
            .filter((descriptor) => descriptor.name && descriptor.description);
        const commands = [
            ...(opts?.commands ?? []),
            ...descriptors.map((descriptor) => descriptor.name),
        ]
            .map((cmd) => cmd.trim())
            .filter(Boolean);
        if (commands.length === 0) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: "cli registration missing explicit commands metadata",
            });
            return;
        }
        const existing = registry.cliRegistrars.find((entry) => entry.commands.some((command) => commands.includes(command)));
        if (existing) {
            const overlap = commands.find((command) => existing.commands.includes(command));
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: `cli command already registered: ${overlap ?? commands[0]} (${existing.pluginId})`,
            });
            return;
        }
        record.cliCommands.push(...commands);
        registry.cliRegistrars.push({
            pluginId: record.id,
            pluginName: record.name,
            register: registrar,
            commands,
            descriptors,
            source: record.source,
            rootDir: record.rootDir,
        });
    };
    const reservedNodeHostCommands = new Set([
        ...node_commands_js_1.NODE_SYSTEM_RUN_COMMANDS,
        ...node_commands_js_1.NODE_EXEC_APPROVALS_COMMANDS,
        node_commands_js_1.NODE_SYSTEM_NOTIFY_COMMAND,
    ]);
    const registerReload = (record, registration) => {
        const normalize = (values) => (values ?? []).map((value) => value.trim()).filter(Boolean);
        const normalized = {
            restartPrefixes: normalize(registration.restartPrefixes),
            hotPrefixes: normalize(registration.hotPrefixes),
            noopPrefixes: normalize(registration.noopPrefixes),
        };
        if ((normalized.restartPrefixes?.length ?? 0) === 0 &&
            (normalized.hotPrefixes?.length ?? 0) === 0 &&
            (normalized.noopPrefixes?.length ?? 0) === 0) {
            pushDiagnostic({
                level: "warn",
                pluginId: record.id,
                source: record.source,
                message: "reload registration missing prefixes",
            });
            return;
        }
        registry.reloads ?? (registry.reloads = []);
        registry.reloads.push({
            pluginId: record.id,
            pluginName: record.name,
            registration: normalized,
            source: record.source,
            rootDir: record.rootDir,
        });
    };
    const registerNodeHostCommand = (record, nodeCommand) => {
        const command = nodeCommand.command.trim();
        if (!command) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: "node host command registration missing command",
            });
            return;
        }
        if (reservedNodeHostCommands.has(command)) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: `node host command reserved by core: ${command}`,
            });
            return;
        }
        registry.nodeHostCommands ?? (registry.nodeHostCommands = []);
        const existing = registry.nodeHostCommands.find((entry) => entry.command.command === command);
        if (existing) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: `node host command already registered: ${command} (${existing.pluginId})`,
            });
            return;
        }
        registry.nodeHostCommands.push({
            pluginId: record.id,
            pluginName: record.name,
            command: {
                ...nodeCommand,
                command,
                cap: (0, string_coerce_js_1.normalizeOptionalString)(nodeCommand.cap),
            },
            source: record.source,
            rootDir: record.rootDir,
        });
    };
    const registerSecurityAuditCollector = (record, collector) => {
        registry.securityAuditCollectors ?? (registry.securityAuditCollectors = []);
        registry.securityAuditCollectors.push({
            pluginId: record.id,
            pluginName: record.name,
            collector,
            source: record.source,
            rootDir: record.rootDir,
        });
    };
    const registerService = (record, service) => {
        const id = service.id.trim();
        if (!id) {
            return;
        }
        const existing = registry.services.find((entry) => entry.service.id === id);
        if (existing) {
            // Idempotent: the same plugin can hit registration twice across snapshot vs
            // activating loads (see #62033). Keep the first registration.
            if (existing.pluginId === record.id) {
                return;
            }
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: `service already registered: ${id} (${existing.pluginId})`,
            });
            return;
        }
        record.services.push(id);
        registry.services.push({
            pluginId: record.id,
            pluginName: record.name,
            service,
            source: record.source,
            rootDir: record.rootDir,
        });
    };
    const registerCommand = (record, command) => {
        const name = command.name.trim();
        if (!name) {
            pushDiagnostic({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: "command registration missing name",
            });
            return;
        }
        // For snapshot (non-activating) loads, record the command locally without touching the
        // global plugin command registry so running gateway commands stay intact.
        // We still validate the command definition so diagnostics match the real activation path.
        // NOTE: cross-plugin duplicate command detection is intentionally skipped here because
        // snapshot registries are isolated and never write to the global command table. Conflicts
        // will surface when the plugin is loaded via the normal activation path at gateway startup.
        if (!registryParams.activateGlobalSideEffects) {
            const validationError = (0, command_registration_js_1.validatePluginCommandDefinition)(command);
            if (validationError) {
                pushDiagnostic({
                    level: "error",
                    pluginId: record.id,
                    source: record.source,
                    message: `command registration failed: ${validationError}`,
                });
                return;
            }
        }
        else {
            const result = (0, command_registration_js_1.registerPluginCommand)(record.id, command, {
                pluginName: record.name,
                pluginRoot: record.rootDir,
            });
            if (!result.ok) {
                pushDiagnostic({
                    level: "error",
                    pluginId: record.id,
                    source: record.source,
                    message: `command registration failed: ${result.error}`,
                });
                return;
            }
        }
        record.commands.push(name);
        registry.commands.push({
            pluginId: record.id,
            pluginName: record.name,
            command,
            source: record.source,
            rootDir: record.rootDir,
        });
    };
    const registerTypedHook = (record, hookName, handler, opts, policy) => {
        if (!(0, types_js_1.isPluginHookName)(hookName)) {
            pushDiagnostic({
                level: "warn",
                pluginId: record.id,
                source: record.source,
                message: `unknown typed hook "${String(hookName)}" ignored`,
            });
            return;
        }
        let effectiveHandler = handler;
        if (policy?.allowPromptInjection === false && (0, types_js_1.isPromptInjectionHookName)(hookName)) {
            if (hookName === "before_prompt_build") {
                pushDiagnostic({
                    level: "warn",
                    pluginId: record.id,
                    source: record.source,
                    message: `typed hook "${hookName}" blocked by plugins.entries.${record.id}.hooks.allowPromptInjection=false`,
                });
                return;
            }
            if (hookName === "before_agent_start") {
                pushDiagnostic({
                    level: "warn",
                    pluginId: record.id,
                    source: record.source,
                    message: `typed hook "${hookName}" prompt fields constrained by plugins.entries.${record.id}.hooks.allowPromptInjection=false`,
                });
                effectiveHandler = constrainLegacyPromptInjectionHook(handler);
            }
        }
        record.hookCount += 1;
        registry.typedHooks.push({
            pluginId: record.id,
            hookName,
            handler: effectiveHandler,
            priority: opts?.priority,
            source: record.source,
        });
    };
    const registerConversationBindingResolvedHandler = (record, handler) => {
        registry.conversationBindingResolvedHandlers.push({
            pluginId: record.id,
            pluginName: record.name,
            pluginRoot: record.rootDir,
            handler,
            source: record.source,
            rootDir: record.rootDir,
        });
    };
    const normalizeLogger = (logger) => ({
        info: logger.info,
        warn: logger.warn,
        error: logger.error,
        debug: logger.debug,
    });
    const pluginRuntimeById = new Map();
    const resolvePluginRuntime = (pluginId) => {
        const cached = pluginRuntimeById.get(pluginId);
        if (cached) {
            return cached;
        }
        const runtime = new Proxy(registryParams.runtime, {
            get(target, prop, receiver) {
                if (prop !== "subagent") {
                    return Reflect.get(target, prop, receiver);
                }
                const subagent = Reflect.get(target, prop, receiver);
                return {
                    run: (params) => (0, gateway_request_scope_js_1.withPluginRuntimePluginIdScope)(pluginId, () => subagent.run(params)),
                    waitForRun: (params) => (0, gateway_request_scope_js_1.withPluginRuntimePluginIdScope)(pluginId, () => subagent.waitForRun(params)),
                    getSessionMessages: (params) => (0, gateway_request_scope_js_1.withPluginRuntimePluginIdScope)(pluginId, () => subagent.getSessionMessages(params)),
                    getSession: (params) => (0, gateway_request_scope_js_1.withPluginRuntimePluginIdScope)(pluginId, () => subagent.getSession(params)),
                    deleteSession: (params) => (0, gateway_request_scope_js_1.withPluginRuntimePluginIdScope)(pluginId, () => subagent.deleteSession(params)),
                };
            },
        });
        pluginRuntimeById.set(pluginId, runtime);
        return runtime;
    };
    const createApi = (record, params) => {
        const registrationMode = params.registrationMode ?? "full";
        return (0, api_builder_js_1.buildPluginApi)({
            id: record.id,
            name: record.name,
            version: record.version,
            description: record.description,
            source: record.source,
            rootDir: record.rootDir,
            registrationMode,
            config: params.config,
            pluginConfig: params.pluginConfig,
            runtime: resolvePluginRuntime(record.id),
            logger: normalizeLogger(registryParams.logger),
            resolvePath: (input) => (0, utils_js_1.resolveUserPath)(input),
            handlers: {
                ...(registrationMode === "full"
                    ? {
                        registerTool: (tool, opts) => registerTool(record, tool, opts),
                        registerHook: (events, handler, opts) => registerHook(record, events, handler, opts, params.config),
                        registerHttpRoute: (routeParams) => registerHttpRoute(record, routeParams),
                        registerProvider: (provider) => registerProvider(record, provider),
                        registerAgentHarness: (harness) => registerAgentHarness(record, harness),
                        registerSpeechProvider: (provider) => registerSpeechProvider(record, provider),
                        registerRealtimeTranscriptionProvider: (provider) => registerRealtimeTranscriptionProvider(record, provider),
                        registerRealtimeVoiceProvider: (provider) => registerRealtimeVoiceProvider(record, provider),
                        registerMediaUnderstandingProvider: (provider) => registerMediaUnderstandingProvider(record, provider),
                        registerImageGenerationProvider: (provider) => registerImageGenerationProvider(record, provider),
                        registerVideoGenerationProvider: (provider) => registerVideoGenerationProvider(record, provider),
                        registerMusicGenerationProvider: (provider) => registerMusicGenerationProvider(record, provider),
                        registerWebFetchProvider: (provider) => registerWebFetchProvider(record, provider),
                        registerWebSearchProvider: (provider) => registerWebSearchProvider(record, provider),
                        registerGatewayMethod: (method, handler, opts) => registerGatewayMethod(record, method, handler, opts),
                        registerService: (service) => registerService(record, service),
                        registerCliBackend: (backend) => registerCliBackend(record, backend),
                        registerTextTransforms: (transforms) => registerTextTransforms(record, transforms),
                        registerReload: (registration) => registerReload(record, registration),
                        registerNodeHostCommand: (command) => registerNodeHostCommand(record, command),
                        registerSecurityAuditCollector: (collector) => registerSecurityAuditCollector(record, collector),
                        registerInteractiveHandler: (registration) => {
                            const result = (0, interactive_registry_js_1.registerPluginInteractiveHandler)(record.id, registration, {
                                pluginName: record.name,
                                pluginRoot: record.rootDir,
                            });
                            if (!result.ok) {
                                pushDiagnostic({
                                    level: "warn",
                                    pluginId: record.id,
                                    source: record.source,
                                    message: result.error ?? "interactive handler registration failed",
                                });
                            }
                        },
                        onConversationBindingResolved: (handler) => registerConversationBindingResolvedHandler(record, handler),
                        registerCommand: (command) => registerCommand(record, command),
                        registerContextEngine: (id, factory) => {
                            if (id === (0, slots_js_1.defaultSlotIdForKey)("contextEngine")) {
                                pushDiagnostic({
                                    level: "error",
                                    pluginId: record.id,
                                    source: record.source,
                                    message: `context engine id reserved by core: ${id}`,
                                });
                                return;
                            }
                            const result = (0, registry_js_2.registerContextEngineForOwner)(id, factory, `plugin:${record.id}`, {
                                allowSameOwnerRefresh: true,
                            });
                            if (!result.ok) {
                                pushDiagnostic({
                                    level: "error",
                                    pluginId: record.id,
                                    source: record.source,
                                    message: `context engine already registered: ${id} (${result.existingOwner})`,
                                });
                                return;
                            }
                            if (!record.contextEngineIds?.includes(id)) {
                                record.contextEngineIds = [...(record.contextEngineIds ?? []), id];
                            }
                        },
                        registerCompactionProvider: (provider) => {
                            const existing = (0, compaction_provider_js_1.getRegisteredCompactionProvider)(provider.id);
                            if (existing) {
                                const ownerDetail = existing.ownerPluginId
                                    ? ` (owner: ${existing.ownerPluginId})`
                                    : "";
                                pushDiagnostic({
                                    level: "error",
                                    pluginId: record.id,
                                    source: record.source,
                                    message: `compaction provider already registered: ${provider.id}${ownerDetail}`,
                                });
                                return;
                            }
                            (0, compaction_provider_js_1.registerCompactionProvider)(provider, { ownerPluginId: record.id });
                        },
                        registerMemoryCapability: (capability) => {
                            if (!(0, slots_js_1.hasKind)(record.kind, "memory")) {
                                pushDiagnostic({
                                    level: "error",
                                    pluginId: record.id,
                                    source: record.source,
                                    message: "only memory plugins can register a memory capability",
                                });
                                return;
                            }
                            if (Array.isArray(record.kind) &&
                                record.kind.length > 1 &&
                                !record.memorySlotSelected) {
                                pushDiagnostic({
                                    level: "warn",
                                    pluginId: record.id,
                                    source: record.source,
                                    message: "dual-kind plugin not selected for memory slot; skipping memory capability registration",
                                });
                                return;
                            }
                            (0, memory_state_js_1.registerMemoryCapability)(record.id, capability);
                        },
                        registerMemoryPromptSection: (builder) => {
                            if (!(0, slots_js_1.hasKind)(record.kind, "memory")) {
                                pushDiagnostic({
                                    level: "error",
                                    pluginId: record.id,
                                    source: record.source,
                                    message: "only memory plugins can register a memory prompt section",
                                });
                                return;
                            }
                            if (Array.isArray(record.kind) &&
                                record.kind.length > 1 &&
                                !record.memorySlotSelected) {
                                pushDiagnostic({
                                    level: "warn",
                                    pluginId: record.id,
                                    source: record.source,
                                    message: "dual-kind plugin not selected for memory slot; skipping memory prompt section registration",
                                });
                                return;
                            }
                            (0, memory_state_js_1.registerMemoryPromptSection)(builder);
                        },
                        registerMemoryPromptSupplement: (builder) => {
                            (0, memory_state_js_1.registerMemoryPromptSupplement)(record.id, builder);
                        },
                        registerMemoryCorpusSupplement: (supplement) => {
                            (0, memory_state_js_1.registerMemoryCorpusSupplement)(record.id, supplement);
                        },
                        registerMemoryFlushPlan: (resolver) => {
                            if (!(0, slots_js_1.hasKind)(record.kind, "memory")) {
                                pushDiagnostic({
                                    level: "error",
                                    pluginId: record.id,
                                    source: record.source,
                                    message: "only memory plugins can register a memory flush plan",
                                });
                                return;
                            }
                            if (Array.isArray(record.kind) &&
                                record.kind.length > 1 &&
                                !record.memorySlotSelected) {
                                pushDiagnostic({
                                    level: "warn",
                                    pluginId: record.id,
                                    source: record.source,
                                    message: "dual-kind plugin not selected for memory slot; skipping memory flush plan registration",
                                });
                                return;
                            }
                            (0, memory_state_js_1.registerMemoryFlushPlanResolver)(resolver);
                        },
                        registerMemoryRuntime: (runtime) => {
                            if (!(0, slots_js_1.hasKind)(record.kind, "memory")) {
                                pushDiagnostic({
                                    level: "error",
                                    pluginId: record.id,
                                    source: record.source,
                                    message: "only memory plugins can register a memory runtime",
                                });
                                return;
                            }
                            if (Array.isArray(record.kind) &&
                                record.kind.length > 1 &&
                                !record.memorySlotSelected) {
                                pushDiagnostic({
                                    level: "warn",
                                    pluginId: record.id,
                                    source: record.source,
                                    message: "dual-kind plugin not selected for memory slot; skipping memory runtime registration",
                                });
                                return;
                            }
                            (0, memory_state_js_1.registerMemoryRuntime)(runtime);
                        },
                        registerMemoryEmbeddingProvider: (adapter) => {
                            if ((0, slots_js_1.hasKind)(record.kind, "memory")) {
                                if (Array.isArray(record.kind) &&
                                    record.kind.length > 1 &&
                                    !record.memorySlotSelected) {
                                    pushDiagnostic({
                                        level: "warn",
                                        pluginId: record.id,
                                        source: record.source,
                                        message: "dual-kind plugin not selected for memory slot; skipping memory embedding provider registration",
                                    });
                                    return;
                                }
                            }
                            else if (!(record.contracts?.memoryEmbeddingProviders ?? []).includes(adapter.id)) {
                                pushDiagnostic({
                                    level: "error",
                                    pluginId: record.id,
                                    source: record.source,
                                    message: `plugin must own memory slot or declare contracts.memoryEmbeddingProviders for adapter: ${adapter.id}`,
                                });
                                return;
                            }
                            const existing = (0, memory_embedding_providers_js_1.getRegisteredMemoryEmbeddingProvider)(adapter.id);
                            if (existing) {
                                const ownerDetail = existing.ownerPluginId
                                    ? ` (owner: ${existing.ownerPluginId})`
                                    : "";
                                pushDiagnostic({
                                    level: "error",
                                    pluginId: record.id,
                                    source: record.source,
                                    message: `memory embedding provider already registered: ${adapter.id}${ownerDetail}`,
                                });
                                return;
                            }
                            (0, memory_embedding_providers_js_1.registerMemoryEmbeddingProvider)(adapter, {
                                ownerPluginId: record.id,
                            });
                            registry.memoryEmbeddingProviders.push({
                                pluginId: record.id,
                                pluginName: record.name,
                                provider: adapter,
                                source: record.source,
                                rootDir: record.rootDir,
                            });
                        },
                        on: (hookName, handler, opts) => registerTypedHook(record, hookName, handler, opts, params.hookPolicy),
                    }
                    : {}),
                // Allow setup-only/setup-runtime paths to surface parse-time CLI metadata
                // without opting into the wider full-registration surface.
                registerCli: (registrar, opts) => registerCli(record, registrar, opts),
                registerChannel: (registration) => registerChannel(record, registration, registrationMode),
            },
        });
    };
    const rollbackPluginGlobalSideEffects = (pluginId) => {
        if (registryParams.activateGlobalSideEffects === false) {
            return;
        }
        (0, command_registry_state_js_1.clearPluginCommandsForPlugin)(pluginId);
        (0, interactive_registry_js_1.clearPluginInteractiveHandlersForPlugin)(pluginId);
        (0, registry_js_2.clearContextEnginesForOwner)(`plugin:${pluginId}`);
        const hookRollbackEntries = pluginHookRollback.get(pluginId) ?? [];
        for (const entry of hookRollbackEntries.toReversed()) {
            const activeRegistrations = activePluginHookRegistrations.get(entry.name) ?? [];
            for (const registration of activeRegistrations) {
                (0, internal_hooks_js_1.unregisterInternalHook)(registration.event, registration.handler);
            }
            if (entry.previousRegistrations.length === 0) {
                activePluginHookRegistrations.delete(entry.name);
                continue;
            }
            for (const registration of entry.previousRegistrations) {
                (0, internal_hooks_js_1.registerInternalHook)(registration.event, registration.handler);
            }
            activePluginHookRegistrations.set(entry.name, [...entry.previousRegistrations]);
        }
        pluginHookRollback.delete(pluginId);
    };
    return {
        registry,
        createApi,
        rollbackPluginGlobalSideEffects,
        pushDiagnostic,
        registerTool,
        registerChannel,
        registerProvider,
        registerAgentHarness,
        registerCliBackend,
        registerTextTransforms,
        registerSpeechProvider,
        registerRealtimeTranscriptionProvider,
        registerRealtimeVoiceProvider,
        registerMediaUnderstandingProvider,
        registerImageGenerationProvider,
        registerVideoGenerationProvider,
        registerMusicGenerationProvider,
        registerWebSearchProvider,
        registerGatewayMethod,
        registerCli,
        registerReload,
        registerNodeHostCommand,
        registerSecurityAuditCollector,
        registerService,
        registerCommand,
        registerHook,
        registerTypedHook,
    };
}
