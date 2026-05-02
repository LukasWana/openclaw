"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildPluginSnapshotReport = buildPluginSnapshotReport;
exports.buildPluginDiagnosticsReport = buildPluginDiagnosticsReport;
exports.buildPluginInspectReport = buildPluginInspectReport;
exports.buildAllPluginInspectReports = buildAllPluginInspectReports;
exports.buildPluginCompatibilityWarnings = buildPluginCompatibilityWarnings;
exports.buildPluginCompatibilityNotices = buildPluginCompatibilityNotices;
exports.formatPluginCompatibilityNotice = formatPluginCompatibilityNotice;
exports.summarizePluginCompatibility = summarizePluginCompatibility;
const workspace_js_1 = require("../agents/workspace.js");
const config_js_1 = require("../config/config.js");
const version_js_1 = require("../config/version.js");
const facade_runtime_js_1 = require("../plugin-sdk/facade-runtime.js");
const version_js_2 = require("../version.js");
const bundle_lsp_js_1 = require("./bundle-lsp.js");
const bundle_mcp_js_1 = require("./bundle-mcp.js");
const bundled_compat_js_1 = require("./bundled-compat.js");
const config_state_js_1 = require("./config-state.js");
const loader_js_1 = require("./loader.js");
const providers_js_1 = require("./providers.js");
const runtime_js_1 = require("./runtime.js");
const load_context_js_1 = require("./runtime/load-context.js");
const metadata_registry_loader_js_1 = require("./runtime/metadata-registry-loader.js");
const slots_js_1 = require("./slots.js");
function buildCompatibilityNoticesForInspect(inspect) {
    const warnings = [];
    if (inspect.usesLegacyBeforeAgentStart) {
        warnings.push({
            pluginId: inspect.plugin.id,
            code: "legacy-before-agent-start",
            severity: "warn",
            message: "still uses legacy before_agent_start; keep regression coverage on this plugin, and prefer before_model_resolve/before_prompt_build for new work.",
        });
    }
    if (inspect.shape === "hook-only") {
        warnings.push({
            pluginId: inspect.plugin.id,
            code: "hook-only",
            severity: "info",
            message: "is hook-only. This remains a supported compatibility path, but it has not migrated to explicit capability registration yet.",
        });
    }
    return warnings;
}
function resolveReportedPluginVersion(plugin, env) {
    if (plugin.origin !== "bundled") {
        return plugin.version;
    }
    return ((0, version_js_1.normalizeOpenClawVersionBase)((0, version_js_2.resolveCompatibilityHostVersion)(env)) ??
        (0, version_js_1.normalizeOpenClawVersionBase)(plugin.version) ??
        plugin.version);
}
function buildPluginReport(params, loadModules) {
    const baseContext = (0, load_context_js_1.resolvePluginRuntimeLoadContext)({
        config: params?.config ?? (0, config_js_1.loadConfig)(),
        env: params?.env,
        workspaceDir: params?.workspaceDir,
    });
    const workspaceDir = baseContext.workspaceDir ?? (0, workspace_js_1.resolveDefaultAgentWorkspaceDir)();
    const context = workspaceDir === baseContext.workspaceDir
        ? baseContext
        : {
            ...baseContext,
            workspaceDir,
        };
    const rawConfig = context.rawConfig;
    const config = context.config;
    // Apply bundled-provider allowlist compat so that `plugins list` and `doctor`
    // report the same loaded/disabled status the gateway uses at runtime.  Without
    // this, bundled provider plugins are incorrectly shown as "disabled" when
    // `plugins.allow` is set because the allowlist check runs before the
    // bundled-default-enable check.  Scoped to bundled providers only (not all
    // bundled plugins) to match the runtime compat surface in providers.runtime.ts.
    const bundledProviderIds = (0, providers_js_1.resolveBundledProviderCompatPluginIds)({
        config,
        workspaceDir,
        env: params?.env,
    });
    const effectiveConfig = (0, bundled_compat_js_1.withBundledPluginAllowlistCompat)({
        config,
        pluginIds: bundledProviderIds,
    });
    const runtimeCompatConfig = (0, bundled_compat_js_1.withBundledPluginEnablementCompat)({
        config: effectiveConfig,
        pluginIds: bundledProviderIds,
    });
    const registry = loadModules
        ? (0, loader_js_1.loadOpenClawPlugins)((0, load_context_js_1.buildPluginRuntimeLoadOptions)(context, {
            config: runtimeCompatConfig,
            activationSourceConfig: rawConfig,
            workspaceDir,
            env: params?.env,
            loadModules,
            activate: false,
            cache: false,
        }))
        : (0, metadata_registry_loader_js_1.loadPluginMetadataRegistrySnapshot)({
            config: runtimeCompatConfig,
            activationSourceConfig: rawConfig,
            workspaceDir,
            env: params?.env,
            loadModules: false,
        });
    const importedPluginIds = new Set([
        ...(loadModules
            ? registry.plugins
                .filter((plugin) => plugin.status === "loaded" && plugin.format !== "bundle")
                .map((plugin) => plugin.id)
            : []),
        ...(0, runtime_js_1.listImportedRuntimePluginIds)(),
        ...(0, facade_runtime_js_1.listImportedBundledPluginFacadeIds)(),
    ]);
    return {
        workspaceDir,
        ...registry,
        plugins: registry.plugins.map((plugin) => ({
            ...plugin,
            imported: plugin.format !== "bundle" && importedPluginIds.has(plugin.id),
            version: resolveReportedPluginVersion(plugin, params?.env),
        })),
    };
}
function buildPluginSnapshotReport(params) {
    return buildPluginReport(params, false);
}
function buildPluginDiagnosticsReport(params) {
    return buildPluginReport(params, true);
}
function buildCapabilityEntries(plugin) {
    return [
        { kind: "cli-backend", ids: plugin.cliBackendIds ?? [] },
        { kind: "text-inference", ids: plugin.providerIds },
        { kind: "speech", ids: plugin.speechProviderIds },
        { kind: "realtime-transcription", ids: plugin.realtimeTranscriptionProviderIds },
        { kind: "realtime-voice", ids: plugin.realtimeVoiceProviderIds },
        { kind: "media-understanding", ids: plugin.mediaUnderstandingProviderIds },
        { kind: "image-generation", ids: plugin.imageGenerationProviderIds },
        { kind: "web-search", ids: plugin.webSearchProviderIds },
        { kind: "agent-harness", ids: plugin.agentHarnessIds },
        {
            kind: "context-engine",
            ids: plugin.status === "loaded" && (0, slots_js_1.hasKind)(plugin.kind, "context-engine")
                ? (plugin.contextEngineIds ?? [])
                : [],
        },
        { kind: "channel", ids: plugin.channelIds },
    ].filter((entry) => entry.ids.length > 0);
}
function deriveInspectShape(params) {
    if (params.capabilityCount > 1) {
        return "hybrid-capability";
    }
    if (params.capabilityCount === 1) {
        return "plain-capability";
    }
    const hasOnlyHooks = params.typedHookCount + params.customHookCount > 0 &&
        params.toolCount === 0 &&
        params.commandCount === 0 &&
        params.cliCount === 0 &&
        params.serviceCount === 0 &&
        params.gatewayMethodCount === 0 &&
        params.httpRouteCount === 0;
    if (hasOnlyHooks) {
        return "hook-only";
    }
    return "non-capability";
}
function buildPluginInspectReport(params) {
    const rawConfig = params.config ?? (0, config_js_1.loadConfig)();
    const config = (0, load_context_js_1.resolvePluginRuntimeLoadContext)({
        config: rawConfig,
        env: params.env,
        workspaceDir: params.workspaceDir,
    }).config;
    const report = params.report ??
        buildPluginDiagnosticsReport({
            config: rawConfig,
            workspaceDir: params.workspaceDir,
            env: params.env,
        });
    const plugin = report.plugins.find((entry) => entry.id === params.id || entry.name === params.id);
    if (!plugin) {
        return null;
    }
    const capabilities = buildCapabilityEntries(plugin);
    const typedHooks = report.typedHooks
        .filter((entry) => entry.pluginId === plugin.id)
        .map((entry) => ({
        name: entry.hookName,
        priority: entry.priority,
    }))
        .toSorted((a, b) => a.name.localeCompare(b.name));
    const customHooks = report.hooks
        .filter((entry) => entry.pluginId === plugin.id)
        .map((entry) => ({
        name: entry.entry.hook.name,
        events: [...entry.events].toSorted(),
    }))
        .toSorted((a, b) => a.name.localeCompare(b.name));
    const tools = report.tools
        .filter((entry) => entry.pluginId === plugin.id)
        .map((entry) => ({
        names: [...entry.names],
        optional: entry.optional,
    }));
    const diagnostics = report.diagnostics.filter((entry) => entry.pluginId === plugin.id);
    const policyEntry = (0, config_state_js_1.normalizePluginsConfig)(config.plugins).entries[plugin.id];
    const capabilityCount = capabilities.length;
    const shape = deriveInspectShape({
        capabilityCount,
        typedHookCount: typedHooks.length,
        customHookCount: customHooks.length,
        toolCount: tools.length,
        commandCount: plugin.commands.length,
        cliCount: plugin.cliCommands.length,
        serviceCount: plugin.services.length,
        gatewayMethodCount: plugin.gatewayMethods.length,
        httpRouteCount: plugin.httpRoutes,
    });
    // Populate MCP server info for bundle-format plugins with a known rootDir.
    let mcpServers = [];
    if (plugin.format === "bundle" && plugin.bundleFormat && plugin.rootDir) {
        const mcpSupport = (0, bundle_mcp_js_1.inspectBundleMcpRuntimeSupport)({
            pluginId: plugin.id,
            rootDir: plugin.rootDir,
            bundleFormat: plugin.bundleFormat,
        });
        mcpServers = [
            ...mcpSupport.supportedServerNames.map((name) => ({
                name,
                hasStdioTransport: true,
            })),
            ...mcpSupport.unsupportedServerNames.map((name) => ({
                name,
                hasStdioTransport: false,
            })),
        ];
    }
    // Populate LSP server info for bundle-format plugins with a known rootDir.
    let lspServers = [];
    if (plugin.format === "bundle" && plugin.bundleFormat && plugin.rootDir) {
        const lspSupport = (0, bundle_lsp_js_1.inspectBundleLspRuntimeSupport)({
            pluginId: plugin.id,
            rootDir: plugin.rootDir,
            bundleFormat: plugin.bundleFormat,
        });
        lspServers = [
            ...lspSupport.supportedServerNames.map((name) => ({
                name,
                hasStdioTransport: true,
            })),
            ...lspSupport.unsupportedServerNames.map((name) => ({
                name,
                hasStdioTransport: false,
            })),
        ];
    }
    const usesLegacyBeforeAgentStart = typedHooks.some((entry) => entry.name === "before_agent_start");
    const compatibility = buildCompatibilityNoticesForInspect({
        plugin,
        shape,
        usesLegacyBeforeAgentStart,
    });
    return {
        workspaceDir: report.workspaceDir,
        plugin,
        shape,
        capabilityMode: capabilityCount === 0 ? "none" : capabilityCount === 1 ? "plain" : "hybrid",
        capabilityCount,
        capabilities,
        typedHooks,
        customHooks,
        tools,
        commands: [...plugin.commands],
        cliCommands: [...plugin.cliCommands],
        services: [...plugin.services],
        gatewayMethods: [...plugin.gatewayMethods],
        mcpServers,
        lspServers,
        httpRouteCount: plugin.httpRoutes,
        bundleCapabilities: plugin.bundleCapabilities ?? [],
        diagnostics,
        policy: {
            allowPromptInjection: policyEntry?.hooks?.allowPromptInjection,
            allowModelOverride: policyEntry?.subagent?.allowModelOverride,
            allowedModels: [...(policyEntry?.subagent?.allowedModels ?? [])],
            hasAllowedModelsConfig: policyEntry?.subagent?.hasAllowedModelsConfig === true,
        },
        usesLegacyBeforeAgentStart,
        compatibility,
    };
}
function buildAllPluginInspectReports(params) {
    const rawConfig = params?.config ?? (0, config_js_1.loadConfig)();
    const report = params?.report ??
        buildPluginDiagnosticsReport({
            config: rawConfig,
            workspaceDir: params?.workspaceDir,
            env: params?.env,
        });
    return report.plugins
        .map((plugin) => buildPluginInspectReport({
        id: plugin.id,
        config: rawConfig,
        report,
    }))
        .filter((entry) => entry !== null);
}
function buildPluginCompatibilityWarnings(params) {
    return buildPluginCompatibilityNotices(params).map(formatPluginCompatibilityNotice);
}
function buildPluginCompatibilityNotices(params) {
    return buildAllPluginInspectReports(params).flatMap((inspect) => inspect.compatibility);
}
function formatPluginCompatibilityNotice(notice) {
    return `${notice.pluginId} ${notice.message}`;
}
function summarizePluginCompatibility(notices) {
    return {
        noticeCount: notices.length,
        pluginCount: new Set(notices.map((notice) => notice.pluginId)).size,
    };
}
