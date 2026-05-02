"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadConfigForInstall = loadConfigForInstall;
exports.runPluginInstallCommand = runPluginInstallCommand;
const node_fs_1 = __importDefault(require("node:fs"));
const channel_doctor_js_1 = require("../commands/doctor/shared/channel-doctor.js");
const config_js_1 = require("../config/config.js");
const install_js_1 = require("../hooks/install.js");
const archive_js_1 = require("../infra/archive.js");
const clawhub_js_1 = require("../infra/clawhub.js");
const errors_js_1 = require("../infra/errors.js");
const bundled_sources_js_1 = require("../plugins/bundled-sources.js");
const clawhub_js_2 = require("../plugins/clawhub.js");
const install_js_2 = require("../plugins/install.js");
const manifest_registry_js_1 = require("../plugins/manifest-registry.js");
const marketplace_js_1 = require("../plugins/marketplace.js");
const runtime_js_1 = require("../runtime.js");
const theme_js_1 = require("../terminal/theme.js");
const utils_js_1 = require("../utils.js");
const install_spec_js_1 = require("./install-spec.js");
const npm_resolution_js_1 = require("./npm-resolution.js");
const plugin_install_config_policy_js_1 = require("./plugin-install-config-policy.js");
const plugin_install_plan_js_1 = require("./plugin-install-plan.js");
const plugins_command_helpers_js_1 = require("./plugins-command-helpers.js");
const plugins_install_persist_js_1 = require("./plugins-install-persist.js");
function resolveInstallMode(force) {
    return force ? "update" : "install";
}
function resolveInstallSafetyOverrides(overrides) {
    return {
        dangerouslyForceUnsafeInstall: overrides.dangerouslyForceUnsafeInstall,
    };
}
async function installBundledPluginSource(params) {
    const existing = params.config.plugins?.load?.paths ?? [];
    const mergedPaths = Array.from(new Set([...existing, params.bundledSource.localPath]));
    await (0, plugins_install_persist_js_1.persistPluginInstall)({
        config: {
            ...params.config,
            plugins: {
                ...params.config.plugins,
                load: {
                    ...params.config.plugins?.load,
                    paths: mergedPaths,
                },
            },
        },
        pluginId: params.bundledSource.pluginId,
        install: {
            source: "path",
            spec: params.rawSpec,
            sourcePath: params.bundledSource.localPath,
            installPath: params.bundledSource.localPath,
        },
        warningMessage: params.warning,
    });
}
async function tryInstallHookPackFromLocalPath(params) {
    if (params.link) {
        const stat = node_fs_1.default.statSync(params.resolvedPath);
        if (!stat.isDirectory()) {
            return {
                ok: false,
                error: "Linked hook pack paths must be directories.",
            };
        }
        const probe = await (0, install_js_1.installHooksFromPath)({
            ...resolveInstallSafetyOverrides(params.safetyOverrides ?? {}),
            path: params.resolvedPath,
            dryRun: true,
        });
        if (!probe.ok) {
            return probe;
        }
        const existing = params.config.hooks?.internal?.load?.extraDirs ?? [];
        const merged = Array.from(new Set([...existing, params.resolvedPath]));
        await (0, plugins_install_persist_js_1.persistHookPackInstall)({
            config: {
                ...params.config,
                hooks: {
                    ...params.config.hooks,
                    internal: {
                        ...params.config.hooks?.internal,
                        enabled: true,
                        load: {
                            ...params.config.hooks?.internal?.load,
                            extraDirs: merged,
                        },
                    },
                },
            },
            hookPackId: probe.hookPackId,
            hooks: probe.hooks,
            install: {
                source: "path",
                sourcePath: params.resolvedPath,
                installPath: params.resolvedPath,
                version: probe.version,
            },
            successMessage: `Linked hook pack path: ${(0, utils_js_1.shortenHomePath)(params.resolvedPath)}`,
        });
        return { ok: true };
    }
    const result = await (0, install_js_1.installHooksFromPath)({
        ...resolveInstallSafetyOverrides(params.safetyOverrides ?? {}),
        path: params.resolvedPath,
        mode: params.installMode,
        logger: (0, plugins_command_helpers_js_1.createHookPackInstallLogger)(),
    });
    if (!result.ok) {
        return result;
    }
    const source = (0, archive_js_1.resolveArchiveKind)(params.resolvedPath) ? "archive" : "path";
    await (0, plugins_install_persist_js_1.persistHookPackInstall)({
        config: params.config,
        hookPackId: result.hookPackId,
        hooks: result.hooks,
        install: {
            source,
            sourcePath: params.resolvedPath,
            installPath: result.targetDir,
            version: result.version,
        },
    });
    return { ok: true };
}
async function tryInstallHookPackFromNpmSpec(params) {
    const result = await (0, install_js_1.installHooksFromNpmSpec)({
        spec: params.spec,
        mode: params.installMode,
        logger: (0, plugins_command_helpers_js_1.createHookPackInstallLogger)(),
    });
    if (!result.ok) {
        return result;
    }
    const installRecord = (0, npm_resolution_js_1.resolvePinnedNpmInstallRecordForCli)(params.spec, Boolean(params.pin), result.targetDir, result.version, result.npmResolution, runtime_js_1.defaultRuntime.log, theme_js_1.theme.warn);
    await (0, plugins_install_persist_js_1.persistHookPackInstall)({
        config: params.config,
        hookPackId: result.hookPackId,
        hooks: result.hooks,
        install: installRecord,
    });
    return { ok: true };
}
function shouldExitOnForcedUnsafeInstall(params) {
    return (params.forceUnsafeInstall &&
        (params.code === install_js_2.PLUGIN_INSTALL_ERROR_CODE.SECURITY_SCAN_BLOCKED ||
            params.code === install_js_2.PLUGIN_INSTALL_ERROR_CODE.SECURITY_SCAN_FAILED));
}
function isAllowedBundledRecoveryIssue(issue, request) {
    const pluginId = request.bundledPluginId?.trim();
    if (!pluginId) {
        return false;
    }
    return ((issue.path === `channels.${pluginId}` &&
        issue.message === `unknown channel id: ${pluginId}`) ||
        (issue.path === "plugins.load.paths" &&
            typeof issue.message === "string" &&
            issue.message.includes("plugin path not found")));
}
function buildInvalidPluginInstallConfigError(message) {
    const error = new Error(message);
    error.code = "INVALID_CONFIG";
    return error;
}
async function loadConfigFromSnapshotForInstall(request) {
    if ((0, plugin_install_config_policy_js_1.resolvePluginInstallInvalidConfigPolicy)(request) !== "allow-bundled-recovery") {
        throw buildInvalidPluginInstallConfigError("Config invalid; run `openclaw doctor --fix` before installing plugins.");
    }
    const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
    const parsed = (snapshot.parsed ?? {});
    if (!snapshot.exists || Object.keys(parsed).length === 0) {
        throw buildInvalidPluginInstallConfigError("Config file could not be parsed; run `openclaw doctor` to repair it.");
    }
    if (snapshot.legacyIssues.length > 0 ||
        snapshot.issues.length === 0 ||
        snapshot.issues.some((issue) => !isAllowedBundledRecoveryIssue(issue, request))) {
        const pluginLabel = request.bundledPluginId ?? "the requested plugin";
        throw buildInvalidPluginInstallConfigError(`Config invalid outside the bundled recovery path for ${pluginLabel}; run \`openclaw doctor --fix\` before reinstalling it.`);
    }
    let nextConfig = snapshot.config;
    for (const mutation of await (0, channel_doctor_js_1.collectChannelDoctorStaleConfigMutations)(snapshot.config)) {
        nextConfig = mutation.config;
    }
    return nextConfig;
}
async function loadConfigForInstall(request) {
    try {
        return (0, config_js_1.loadConfig)();
    }
    catch (err) {
        if ((0, errors_js_1.extractErrorCode)(err) !== "INVALID_CONFIG") {
            throw err;
        }
    }
    return loadConfigFromSnapshotForInstall(request);
}
async function runPluginInstallCommand(params) {
    const shorthand = !params.opts.marketplace
        ? await (0, marketplace_js_1.resolveMarketplaceInstallShortcut)(params.raw)
        : null;
    if (shorthand?.ok === false) {
        runtime_js_1.defaultRuntime.error(shorthand.error);
        return runtime_js_1.defaultRuntime.exit(1);
    }
    const raw = shorthand?.ok ? shorthand.plugin : params.raw;
    const opts = {
        ...params.opts,
        marketplace: params.opts.marketplace ?? (shorthand?.ok ? shorthand.marketplaceSource : undefined),
    };
    if (opts.marketplace) {
        if (opts.link) {
            runtime_js_1.defaultRuntime.error("`--link` is not supported with `--marketplace`.");
            return runtime_js_1.defaultRuntime.exit(1);
        }
        if (opts.pin) {
            runtime_js_1.defaultRuntime.error("`--pin` is not supported with `--marketplace`.");
            return runtime_js_1.defaultRuntime.exit(1);
        }
    }
    if (opts.link && opts.force) {
        runtime_js_1.defaultRuntime.error("`--force` is not supported with `--link`.");
        return runtime_js_1.defaultRuntime.exit(1);
    }
    const requestResolution = (0, plugin_install_config_policy_js_1.resolvePluginInstallRequestContext)({
        rawSpec: raw,
        marketplace: opts.marketplace,
    });
    if (!requestResolution.ok) {
        runtime_js_1.defaultRuntime.error(requestResolution.error);
        return runtime_js_1.defaultRuntime.exit(1);
    }
    const request = requestResolution.request;
    const cfg = await loadConfigForInstall(request).catch((error) => {
        runtime_js_1.defaultRuntime.error((0, errors_js_1.formatErrorMessage)(error));
        return null;
    });
    if (!cfg) {
        return runtime_js_1.defaultRuntime.exit(1);
    }
    const installMode = resolveInstallMode(opts.force);
    const safetyOverrides = resolveInstallSafetyOverrides(opts);
    if (opts.marketplace) {
        const result = await (0, marketplace_js_1.installPluginFromMarketplace)({
            ...safetyOverrides,
            marketplace: opts.marketplace,
            mode: installMode,
            plugin: raw,
            logger: (0, plugins_command_helpers_js_1.createPluginInstallLogger)(),
        });
        if (!result.ok) {
            runtime_js_1.defaultRuntime.error(result.error);
            return runtime_js_1.defaultRuntime.exit(1);
        }
        (0, manifest_registry_js_1.clearPluginManifestRegistryCache)();
        await (0, plugins_install_persist_js_1.persistPluginInstall)({
            config: cfg,
            pluginId: result.pluginId,
            install: {
                source: "marketplace",
                installPath: result.targetDir,
                version: result.version,
                marketplaceName: result.marketplaceName,
                marketplaceSource: result.marketplaceSource,
                marketplacePlugin: result.marketplacePlugin,
            },
        });
        return;
    }
    const resolved = request.resolvedPath ?? request.normalizedSpec;
    const forceUnsafeInstall = opts.dangerouslyForceUnsafeInstall === true;
    if (node_fs_1.default.existsSync(resolved)) {
        if (opts.link) {
            const existing = cfg.plugins?.load?.paths ?? [];
            const merged = Array.from(new Set([...existing, resolved]));
            const probe = await (0, install_js_2.installPluginFromPath)({
                ...safetyOverrides,
                mode: installMode,
                path: resolved,
                dryRun: true,
                logger: (0, plugins_command_helpers_js_1.createPluginInstallLogger)(),
            });
            if (!probe.ok) {
                if (shouldExitOnForcedUnsafeInstall({ forceUnsafeInstall, code: probe.code })) {
                    runtime_js_1.defaultRuntime.error(probe.error);
                    return runtime_js_1.defaultRuntime.exit(1);
                }
                const hookFallback = await tryInstallHookPackFromLocalPath({
                    config: cfg,
                    installMode,
                    resolvedPath: resolved,
                    safetyOverrides,
                    link: true,
                });
                if (hookFallback.ok) {
                    return;
                }
                runtime_js_1.defaultRuntime.error((0, plugins_command_helpers_js_1.formatPluginInstallWithHookFallbackError)(probe.error, hookFallback.error));
                return runtime_js_1.defaultRuntime.exit(1);
            }
            await (0, plugins_install_persist_js_1.persistPluginInstall)({
                config: {
                    ...cfg,
                    plugins: {
                        ...cfg.plugins,
                        load: {
                            ...cfg.plugins?.load,
                            paths: merged,
                        },
                    },
                },
                pluginId: probe.pluginId,
                install: {
                    source: "path",
                    sourcePath: resolved,
                    installPath: resolved,
                    version: probe.version,
                },
                successMessage: `Linked plugin path: ${(0, utils_js_1.shortenHomePath)(resolved)}`,
            });
            return;
        }
        const result = await (0, install_js_2.installPluginFromPath)({
            ...safetyOverrides,
            mode: installMode,
            path: resolved,
            logger: (0, plugins_command_helpers_js_1.createPluginInstallLogger)(),
        });
        if (!result.ok) {
            if (shouldExitOnForcedUnsafeInstall({ forceUnsafeInstall, code: result.code })) {
                runtime_js_1.defaultRuntime.error(result.error);
                return runtime_js_1.defaultRuntime.exit(1);
            }
            const hookFallback = await tryInstallHookPackFromLocalPath({
                config: cfg,
                installMode,
                resolvedPath: resolved,
                safetyOverrides,
            });
            if (hookFallback.ok) {
                return;
            }
            runtime_js_1.defaultRuntime.error((0, plugins_command_helpers_js_1.formatPluginInstallWithHookFallbackError)(result.error, hookFallback.error));
            return runtime_js_1.defaultRuntime.exit(1);
        }
        (0, manifest_registry_js_1.clearPluginManifestRegistryCache)();
        const source = (0, archive_js_1.resolveArchiveKind)(resolved) ? "archive" : "path";
        await (0, plugins_install_persist_js_1.persistPluginInstall)({
            config: cfg,
            pluginId: result.pluginId,
            install: {
                source,
                sourcePath: resolved,
                installPath: result.targetDir,
                version: result.version,
            },
        });
        return;
    }
    if (opts.link) {
        runtime_js_1.defaultRuntime.error("`--link` requires a local path.");
        return runtime_js_1.defaultRuntime.exit(1);
    }
    if ((0, install_spec_js_1.looksLikeLocalInstallSpec)(raw, [
        ".ts",
        ".js",
        ".mjs",
        ".cjs",
        ".tgz",
        ".tar.gz",
        ".tar",
        ".zip",
    ])) {
        runtime_js_1.defaultRuntime.error(`Path not found: ${resolved}`);
        return runtime_js_1.defaultRuntime.exit(1);
    }
    const bundledPreNpmPlan = (0, plugin_install_plan_js_1.resolveBundledInstallPlanBeforeNpm)({
        rawSpec: raw,
        findBundledSource: (lookup) => (0, bundled_sources_js_1.findBundledPluginSource)({ lookup }),
    });
    if (bundledPreNpmPlan) {
        await installBundledPluginSource({
            config: cfg,
            rawSpec: raw,
            bundledSource: bundledPreNpmPlan.bundledSource,
            warning: bundledPreNpmPlan.warning,
        });
        return;
    }
    const clawhubSpec = (0, clawhub_js_1.parseClawHubPluginSpec)(raw);
    if (clawhubSpec) {
        const result = await (0, clawhub_js_2.installPluginFromClawHub)({
            ...safetyOverrides,
            mode: installMode,
            spec: raw,
            logger: (0, plugins_command_helpers_js_1.createPluginInstallLogger)(),
        });
        if (!result.ok) {
            runtime_js_1.defaultRuntime.error(result.error);
            return runtime_js_1.defaultRuntime.exit(1);
        }
        (0, manifest_registry_js_1.clearPluginManifestRegistryCache)();
        await (0, plugins_install_persist_js_1.persistPluginInstall)({
            config: cfg,
            pluginId: result.pluginId,
            install: {
                source: "clawhub",
                spec: (0, clawhub_js_2.formatClawHubSpecifier)({
                    name: result.clawhub.clawhubPackage,
                    version: result.clawhub.version,
                }),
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
        return;
    }
    const preferredClawHubSpec = (0, plugins_command_helpers_js_1.buildPreferredClawHubSpec)(raw);
    if (preferredClawHubSpec) {
        const clawhubResult = await (0, clawhub_js_2.installPluginFromClawHub)({
            ...safetyOverrides,
            mode: installMode,
            spec: preferredClawHubSpec,
            logger: (0, plugins_command_helpers_js_1.createPluginInstallLogger)(),
        });
        if (clawhubResult.ok) {
            (0, manifest_registry_js_1.clearPluginManifestRegistryCache)();
            await (0, plugins_install_persist_js_1.persistPluginInstall)({
                config: cfg,
                pluginId: clawhubResult.pluginId,
                install: {
                    source: "clawhub",
                    spec: (0, clawhub_js_2.formatClawHubSpecifier)({
                        name: clawhubResult.clawhub.clawhubPackage,
                        version: clawhubResult.clawhub.version,
                    }),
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
            return;
        }
        if ((0, plugins_command_helpers_js_1.decidePreferredClawHubFallback)(clawhubResult) !== "fallback_to_npm") {
            runtime_js_1.defaultRuntime.error(clawhubResult.error);
            return runtime_js_1.defaultRuntime.exit(1);
        }
    }
    const result = await (0, install_js_2.installPluginFromNpmSpec)({
        ...safetyOverrides,
        mode: installMode,
        spec: raw,
        logger: (0, plugins_command_helpers_js_1.createPluginInstallLogger)(),
    });
    if (!result.ok) {
        if (shouldExitOnForcedUnsafeInstall({ forceUnsafeInstall, code: result.code })) {
            runtime_js_1.defaultRuntime.error(result.error);
            return runtime_js_1.defaultRuntime.exit(1);
        }
        const bundledFallbackPlan = (0, plugin_install_plan_js_1.resolveBundledInstallPlanForNpmFailure)({
            rawSpec: raw,
            code: result.code,
            findBundledSource: (lookup) => (0, bundled_sources_js_1.findBundledPluginSource)({ lookup }),
        });
        if (!bundledFallbackPlan) {
            const hookFallback = await tryInstallHookPackFromNpmSpec({
                config: cfg,
                installMode,
                spec: raw,
                pin: opts.pin,
            });
            if (hookFallback.ok) {
                return;
            }
            runtime_js_1.defaultRuntime.error((0, plugins_command_helpers_js_1.formatPluginInstallWithHookFallbackError)(result.error, hookFallback.error));
            return runtime_js_1.defaultRuntime.exit(1);
        }
        await installBundledPluginSource({
            config: cfg,
            rawSpec: raw,
            bundledSource: bundledFallbackPlan.bundledSource,
            warning: bundledFallbackPlan.warning,
        });
        return;
    }
    (0, manifest_registry_js_1.clearPluginManifestRegistryCache)();
    const installRecord = (0, npm_resolution_js_1.resolvePinnedNpmInstallRecordForCli)(raw, Boolean(opts.pin), result.targetDir, result.version, result.npmResolution, runtime_js_1.defaultRuntime.log, theme_js_1.theme.warn);
    await (0, plugins_install_persist_js_1.persistPluginInstall)({
        config: cfg,
        pluginId: result.pluginId,
        install: installRecord,
    });
}
