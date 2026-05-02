"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handlePluginsCommand = void 0;
const node_fs_1 = __importDefault(require("node:fs"));
const npm_resolution_js_1 = require("../../cli/npm-resolution.js");
const plugins_command_helpers_js_1 = require("../../cli/plugins-command-helpers.js");
const plugins_install_persist_js_1 = require("../../cli/plugins-install-persist.js");
const config_js_1 = require("../../config/config.js");
const archive_js_1 = require("../../infra/archive.js");
const clawhub_js_1 = require("../../infra/clawhub.js");
const clawhub_js_2 = require("../../plugins/clawhub.js");
const install_js_1 = require("../../plugins/install.js");
const manifest_registry_js_1 = require("../../plugins/manifest-registry.js");
const status_js_1 = require("../../plugins/status.js");
const toggle_config_js_1 = require("../../plugins/toggle-config.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const command_gates_js_1 = require("./command-gates.js");
const plugins_commands_js_1 = require("./plugins-commands.js");
function renderJsonBlock(label, value) {
    return `${label}\n\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\``;
}
function buildPluginInspectJson(params) {
    const inspect = (0, status_js_1.buildPluginInspectReport)({
        id: params.id,
        config: params.config,
        report: params.report,
    });
    if (!inspect) {
        return null;
    }
    return {
        inspect,
        compatibilityWarnings: inspect.compatibility.map((warning) => ({
            code: warning.code,
            severity: warning.severity,
            message: (0, status_js_1.formatPluginCompatibilityNotice)(warning),
        })),
        install: params.config.plugins?.installs?.[inspect.plugin.id] ?? null,
    };
}
function buildAllPluginInspectJson(params) {
    return (0, status_js_1.buildAllPluginInspectReports)({
        config: params.config,
        report: params.report,
    }).map((inspect) => ({
        inspect,
        compatibilityWarnings: inspect.compatibility.map((warning) => ({
            code: warning.code,
            severity: warning.severity,
            message: (0, status_js_1.formatPluginCompatibilityNotice)(warning),
        })),
        install: params.config.plugins?.installs?.[inspect.plugin.id] ?? null,
    }));
}
function formatPluginLabel(plugin) {
    if (!plugin.name || plugin.name === plugin.id) {
        return plugin.id;
    }
    return `${plugin.name} (${plugin.id})`;
}
function formatPluginsList(report) {
    if (report.plugins.length === 0) {
        return `🔌 No plugins found for workspace ${report.workspaceDir ?? "(unknown workspace)"}.`;
    }
    const loaded = report.plugins.filter((plugin) => plugin.status === "loaded").length;
    const lines = [
        `🔌 Plugins (${loaded}/${report.plugins.length} loaded)`,
        ...report.plugins.map((plugin) => {
            const format = plugin.bundleFormat
                ? `${plugin.format ?? "openclaw"}/${plugin.bundleFormat}`
                : (plugin.format ?? "openclaw");
            return `- ${formatPluginLabel(plugin)} [${plugin.status}] ${format}`;
        }),
    ];
    return lines.join("\n");
}
function findPlugin(report, rawName) {
    const target = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(rawName);
    if (!target) {
        return undefined;
    }
    return report.plugins.find((plugin) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(plugin.id) === target ||
        (0, string_coerce_js_1.normalizeOptionalLowercaseString)(plugin.name) === target);
}
function looksLikeLocalPluginInstallSpec(raw) {
    return (raw.startsWith(".") ||
        raw.startsWith("~") ||
        raw.startsWith("/") ||
        raw.endsWith(".ts") ||
        raw.endsWith(".js") ||
        raw.endsWith(".mjs") ||
        raw.endsWith(".cjs") ||
        raw.endsWith(".tgz") ||
        raw.endsWith(".tar.gz") ||
        raw.endsWith(".tar") ||
        raw.endsWith(".zip"));
}
async function installPluginFromPluginsCommand(params) {
    const fileSpec = (0, plugins_command_helpers_js_1.resolveFileNpmSpecToLocalPath)(params.raw);
    if (fileSpec && !fileSpec.ok) {
        return { ok: false, error: fileSpec.error };
    }
    const normalized = fileSpec && fileSpec.ok ? fileSpec.path : params.raw;
    const resolved = (0, utils_js_1.resolveUserPath)(normalized);
    if (node_fs_1.default.existsSync(resolved)) {
        const result = await (0, install_js_1.installPluginFromPath)({
            path: resolved,
            logger: (0, plugins_command_helpers_js_1.createPluginInstallLogger)(),
        });
        if (!result.ok) {
            return { ok: false, error: result.error };
        }
        (0, manifest_registry_js_1.clearPluginManifestRegistryCache)();
        const source = (0, archive_js_1.resolveArchiveKind)(resolved) ? "archive" : "path";
        await (0, plugins_install_persist_js_1.persistPluginInstall)({
            config: params.config,
            pluginId: result.pluginId,
            install: {
                source,
                sourcePath: resolved,
                installPath: result.targetDir,
                version: result.version,
            },
        });
        return { ok: true, pluginId: result.pluginId };
    }
    if (looksLikeLocalPluginInstallSpec(params.raw)) {
        return { ok: false, error: `Path not found: ${resolved}` };
    }
    const clawhubSpec = (0, clawhub_js_1.parseClawHubPluginSpec)(params.raw);
    if (clawhubSpec) {
        const result = await (0, clawhub_js_2.installPluginFromClawHub)({
            spec: params.raw,
            logger: (0, plugins_command_helpers_js_1.createPluginInstallLogger)(),
        });
        if (!result.ok) {
            return { ok: false, error: result.error };
        }
        (0, manifest_registry_js_1.clearPluginManifestRegistryCache)();
        await (0, plugins_install_persist_js_1.persistPluginInstall)({
            config: params.config,
            pluginId: result.pluginId,
            install: {
                source: "clawhub",
                spec: params.raw,
                installPath: result.targetDir,
                version: result.version,
                integrity: result.clawhub.integrity,
                resolvedAt: result.clawhub.resolvedAt,
                clawhubUrl: result.clawhub.clawhubUrl,
                clawhubPackage: result.clawhub.clawhubPackage,
                clawhubFamily: result.clawhub.clawhubFamily,
                clawhubChannel: result.clawhub.clawhubChannel,
            },
        });
        return { ok: true, pluginId: result.pluginId };
    }
    const preferredClawHubSpec = (0, plugins_command_helpers_js_1.buildPreferredClawHubSpec)(params.raw);
    if (preferredClawHubSpec) {
        const clawhubResult = await (0, clawhub_js_2.installPluginFromClawHub)({
            spec: preferredClawHubSpec,
            logger: (0, plugins_command_helpers_js_1.createPluginInstallLogger)(),
        });
        if (clawhubResult.ok) {
            (0, manifest_registry_js_1.clearPluginManifestRegistryCache)();
            await (0, plugins_install_persist_js_1.persistPluginInstall)({
                config: params.config,
                pluginId: clawhubResult.pluginId,
                install: {
                    source: "clawhub",
                    spec: preferredClawHubSpec,
                    installPath: clawhubResult.targetDir,
                    version: clawhubResult.version,
                    integrity: clawhubResult.clawhub.integrity,
                    resolvedAt: clawhubResult.clawhub.resolvedAt,
                    clawhubUrl: clawhubResult.clawhub.clawhubUrl,
                    clawhubPackage: clawhubResult.clawhub.clawhubPackage,
                    clawhubFamily: clawhubResult.clawhub.clawhubFamily,
                    clawhubChannel: clawhubResult.clawhub.clawhubChannel,
                },
            });
            return { ok: true, pluginId: clawhubResult.pluginId };
        }
        if ((0, plugins_command_helpers_js_1.decidePreferredClawHubFallback)(clawhubResult) !== "fallback_to_npm") {
            return { ok: false, error: clawhubResult.error };
        }
    }
    const result = await (0, install_js_1.installPluginFromNpmSpec)({
        spec: params.raw,
        logger: (0, plugins_command_helpers_js_1.createPluginInstallLogger)(),
    });
    if (!result.ok) {
        return { ok: false, error: result.error };
    }
    (0, manifest_registry_js_1.clearPluginManifestRegistryCache)();
    const installRecord = (0, npm_resolution_js_1.buildNpmInstallRecordFields)({
        spec: params.raw,
        installPath: result.targetDir,
        version: result.version,
        resolution: result.npmResolution,
    });
    await (0, plugins_install_persist_js_1.persistPluginInstall)({
        config: params.config,
        pluginId: result.pluginId,
        install: installRecord,
    });
    return { ok: true, pluginId: result.pluginId };
}
async function loadPluginCommandState(workspaceDir, options) {
    const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
    if (!snapshot.valid) {
        return {
            ok: false,
            path: snapshot.path,
            error: "Config file is invalid; fix it before using /plugins.",
        };
    }
    const config = structuredClone(snapshot.resolved);
    return {
        ok: true,
        path: snapshot.path,
        config,
        report: options?.loadModules === true
            ? (0, status_js_1.buildPluginDiagnosticsReport)({ config, workspaceDir })
            : (0, status_js_1.buildPluginSnapshotReport)({ config, workspaceDir }),
    };
}
async function loadPluginCommandConfig() {
    const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
    if (!snapshot.valid) {
        return {
            ok: false,
            path: snapshot.path,
            error: "Config file is invalid; fix it before using /plugins.",
        };
    }
    return {
        ok: true,
        path: snapshot.path,
        config: structuredClone(snapshot.resolved),
    };
}
const handlePluginsCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const pluginsCommand = (0, plugins_commands_js_1.parsePluginsCommand)(params.command.commandBodyNormalized);
    if (!pluginsCommand) {
        return null;
    }
    const unauthorized = (0, command_gates_js_1.rejectUnauthorizedCommand)(params, "/plugins");
    if (unauthorized) {
        return unauthorized;
    }
    const allowInternalReadOnly = (pluginsCommand.action === "list" || pluginsCommand.action === "inspect") &&
        (0, message_channel_js_1.isInternalMessageChannel)(params.command.channel);
    const nonOwner = allowInternalReadOnly ? null : (0, command_gates_js_1.rejectNonOwnerCommand)(params, "/plugins");
    if (nonOwner) {
        return nonOwner;
    }
    const disabled = (0, command_gates_js_1.requireCommandFlagEnabled)(params.cfg, {
        label: "/plugins",
        configKey: "plugins",
    });
    if (disabled) {
        return disabled;
    }
    if (pluginsCommand.action === "error") {
        return {
            shouldContinue: false,
            reply: { text: `⚠️ ${pluginsCommand.message}` },
        };
    }
    const missingAdminScope = (0, command_gates_js_1.requireGatewayClientScopeForInternalChannel)(params, {
        label: "/plugins write",
        allowedScopes: ["operator.admin"],
        missingText: "❌ /plugins install|enable|disable requires operator.admin for gateway clients.",
    });
    if (missingAdminScope) {
        return missingAdminScope;
    }
    if (pluginsCommand.action === "install") {
        const loadedConfig = await loadPluginCommandConfig();
        if (!loadedConfig.ok) {
            return {
                shouldContinue: false,
                reply: { text: `⚠️ ${loadedConfig.error}` },
            };
        }
        const installed = await installPluginFromPluginsCommand({
            raw: pluginsCommand.spec,
            config: loadedConfig.config,
        });
        if (!installed.ok) {
            return {
                shouldContinue: false,
                reply: { text: `⚠️ ${installed.error}` },
            };
        }
        return {
            shouldContinue: false,
            reply: {
                text: `🔌 Installed plugin "${installed.pluginId}". Restart the gateway to load plugins.`,
            },
        };
    }
    const loaded = await loadPluginCommandState(params.workspaceDir, {
        loadModules: pluginsCommand.action !== "list",
    });
    if (!loaded.ok) {
        return {
            shouldContinue: false,
            reply: { text: `⚠️ ${loaded.error}` },
        };
    }
    if (pluginsCommand.action === "list") {
        return {
            shouldContinue: false,
            reply: { text: formatPluginsList(loaded.report) },
        };
    }
    if (pluginsCommand.action === "inspect") {
        if (!pluginsCommand.name) {
            return {
                shouldContinue: false,
                reply: { text: formatPluginsList(loaded.report) },
            };
        }
        if ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(pluginsCommand.name) === "all") {
            return {
                shouldContinue: false,
                reply: {
                    text: renderJsonBlock("🔌 Plugins", buildAllPluginInspectJson(loaded)),
                },
            };
        }
        const payload = buildPluginInspectJson({
            id: pluginsCommand.name,
            config: loaded.config,
            report: loaded.report,
        });
        if (!payload) {
            return {
                shouldContinue: false,
                reply: { text: `🔌 No plugin named "${pluginsCommand.name}" found.` },
            };
        }
        return {
            shouldContinue: false,
            reply: {
                text: renderJsonBlock(`🔌 Plugin "${payload.inspect.plugin.id}"`, {
                    ...payload.inspect,
                    compatibilityWarnings: payload.compatibilityWarnings,
                    install: payload.install,
                }),
            },
        };
    }
    const plugin = findPlugin(loaded.report, pluginsCommand.name);
    if (!plugin) {
        return {
            shouldContinue: false,
            reply: { text: `🔌 No plugin named "${pluginsCommand.name}" found.` },
        };
    }
    const next = (0, toggle_config_js_1.setPluginEnabledInConfig)(structuredClone(loaded.config), plugin.id, pluginsCommand.action === "enable");
    const validated = (0, config_js_1.validateConfigObjectWithPlugins)(next);
    if (!validated.ok) {
        const issue = validated.issues[0];
        return {
            shouldContinue: false,
            reply: {
                text: `⚠️ Config invalid after /plugins ${pluginsCommand.action} (${issue.path}: ${issue.message}).`,
            },
        };
    }
    await (0, config_js_1.writeConfigFile)(validated.config);
    return {
        shouldContinue: false,
        reply: {
            text: `🔌 Plugin "${plugin.id}" ${pluginsCommand.action}d in ${loaded.path}. Restart the gateway to apply.`,
        },
    };
};
exports.handlePluginsCommand = handlePluginsCommand;
