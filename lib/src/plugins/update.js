"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateNpmInstalledPlugins = updateNpmInstalledPlugins;
exports.syncPluginsForUpdateChannel = syncPluginsForUpdateChannel;
const package_update_utils_js_1 = require("../infra/package-update-utils.js");
const utils_js_1 = require("../utils.js");
const bundled_sources_js_1 = require("./bundled-sources.js");
const clawhub_js_1 = require("./clawhub.js");
const install_js_1 = require("./install.js");
const installs_js_1 = require("./installs.js");
const marketplace_js_1 = require("./marketplace.js");
function formatNpmInstallFailure(params) {
    if (params.result.code === install_js_1.PLUGIN_INSTALL_ERROR_CODE.NPM_PACKAGE_NOT_FOUND) {
        return `Failed to ${params.phase} ${params.pluginId}: npm package not found for ${params.spec}.`;
    }
    return `Failed to ${params.phase} ${params.pluginId}: ${params.result.error}`;
}
function formatMarketplaceInstallFailure(params) {
    return (`Failed to ${params.phase} ${params.pluginId}: ` +
        `${params.error} (marketplace plugin ${params.marketplacePlugin} from ${params.marketplaceSource}).`);
}
function formatClawHubInstallFailure(params) {
    return `Failed to ${params.phase} ${params.pluginId}: ${params.error} (ClawHub ${params.spec}).`;
}
function pathsEqual(left, right, env = process.env) {
    if (!left || !right) {
        return false;
    }
    return (0, utils_js_1.resolveUserPath)(left, env) === (0, utils_js_1.resolveUserPath)(right, env);
}
function buildLoadPathHelpers(existing, env = process.env) {
    let paths = [...existing];
    const resolveSet = () => new Set(paths.map((entry) => (0, utils_js_1.resolveUserPath)(entry, env)));
    let resolved = resolveSet();
    let changed = false;
    const addPath = (value) => {
        const normalized = (0, utils_js_1.resolveUserPath)(value, env);
        if (resolved.has(normalized)) {
            return;
        }
        paths.push(value);
        resolved.add(normalized);
        changed = true;
    };
    const removePath = (value) => {
        const normalized = (0, utils_js_1.resolveUserPath)(value, env);
        if (!resolved.has(normalized)) {
            return;
        }
        paths = paths.filter((entry) => (0, utils_js_1.resolveUserPath)(entry, env) !== normalized);
        resolved = resolveSet();
        changed = true;
    };
    return {
        addPath,
        removePath,
        get changed() {
            return changed;
        },
        get paths() {
            return paths;
        },
    };
}
function replacePluginIdInList(entries, fromId, toId) {
    if (!entries || entries.length === 0 || fromId === toId) {
        return entries;
    }
    const next = [];
    for (const entry of entries) {
        const value = entry === fromId ? toId : entry;
        if (!next.includes(value)) {
            next.push(value);
        }
    }
    return next;
}
function migratePluginConfigId(cfg, fromId, toId) {
    if (fromId === toId) {
        return cfg;
    }
    const installs = cfg.plugins?.installs;
    const entries = cfg.plugins?.entries;
    const slots = cfg.plugins?.slots;
    const allow = replacePluginIdInList(cfg.plugins?.allow, fromId, toId);
    const deny = replacePluginIdInList(cfg.plugins?.deny, fromId, toId);
    const nextInstalls = installs ? { ...installs } : undefined;
    if (nextInstalls && fromId in nextInstalls) {
        const record = nextInstalls[fromId];
        if (record && !(toId in nextInstalls)) {
            nextInstalls[toId] = record;
        }
        delete nextInstalls[fromId];
    }
    const nextEntries = entries ? { ...entries } : undefined;
    if (nextEntries && fromId in nextEntries) {
        const entry = nextEntries[fromId];
        if (entry) {
            nextEntries[toId] = nextEntries[toId]
                ? {
                    ...entry,
                    ...nextEntries[toId],
                }
                : entry;
        }
        delete nextEntries[fromId];
    }
    const nextSlots = slots?.memory === fromId
        ? {
            ...slots,
            memory: toId,
        }
        : slots;
    return {
        ...cfg,
        plugins: {
            ...cfg.plugins,
            allow,
            deny,
            entries: nextEntries,
            installs: nextInstalls,
            slots: nextSlots,
        },
    };
}
function createPluginUpdateIntegrityDriftHandler(params) {
    return async (drift) => {
        const payload = {
            pluginId: params.pluginId,
            spec: drift.spec,
            expectedIntegrity: drift.expectedIntegrity,
            actualIntegrity: drift.actualIntegrity,
            resolvedSpec: drift.resolution.resolvedSpec,
            resolvedVersion: drift.resolution.version,
            dryRun: params.dryRun,
        };
        if (params.onIntegrityDrift) {
            return await params.onIntegrityDrift(payload);
        }
        params.logger.warn?.(`Integrity drift for "${params.pluginId}" (${payload.resolvedSpec ?? payload.spec}): expected ${payload.expectedIntegrity}, got ${payload.actualIntegrity}`);
        return true;
    };
}
async function updateNpmInstalledPlugins(params) {
    const logger = params.logger ?? {};
    const installs = params.config.plugins?.installs ?? {};
    const targets = params.pluginIds?.length ? params.pluginIds : Object.keys(installs);
    const outcomes = [];
    let next = params.config;
    let changed = false;
    for (const pluginId of targets) {
        if (params.skipIds?.has(pluginId)) {
            outcomes.push({
                pluginId,
                status: "skipped",
                message: `Skipping "${pluginId}" (already updated).`,
            });
            continue;
        }
        const record = installs[pluginId];
        if (!record) {
            outcomes.push({
                pluginId,
                status: "skipped",
                message: `No install record for "${pluginId}".`,
            });
            continue;
        }
        if (record.source !== "npm" && record.source !== "marketplace" && record.source !== "clawhub") {
            outcomes.push({
                pluginId,
                status: "skipped",
                message: `Skipping "${pluginId}" (source: ${record.source}).`,
            });
            continue;
        }
        const effectiveSpec = record.source === "npm" ? (params.specOverrides?.[pluginId] ?? record.spec) : record.spec;
        const expectedIntegrity = record.source === "npm" && effectiveSpec === record.spec
            ? (0, package_update_utils_js_1.expectedIntegrityForUpdate)(record.spec, record.integrity)
            : undefined;
        if (record.source === "npm" && !effectiveSpec) {
            outcomes.push({
                pluginId,
                status: "skipped",
                message: `Skipping "${pluginId}" (missing npm spec).`,
            });
            continue;
        }
        if (record.source === "clawhub" && !record.clawhubPackage) {
            outcomes.push({
                pluginId,
                status: "skipped",
                message: `Skipping "${pluginId}" (missing ClawHub package metadata).`,
            });
            continue;
        }
        if (record.source === "marketplace" &&
            (!record.marketplaceSource || !record.marketplacePlugin)) {
            outcomes.push({
                pluginId,
                status: "skipped",
                message: `Skipping "${pluginId}" (missing marketplace source metadata).`,
            });
            continue;
        }
        let installPath;
        try {
            installPath = record.installPath ?? (0, install_js_1.resolvePluginInstallDir)(pluginId);
        }
        catch (err) {
            outcomes.push({
                pluginId,
                status: "error",
                message: `Invalid install path for "${pluginId}": ${String(err)}`,
            });
            continue;
        }
        const currentVersion = await (0, package_update_utils_js_1.readInstalledPackageVersion)(installPath);
        if (params.dryRun) {
            let probe;
            try {
                probe =
                    record.source === "npm"
                        ? await (0, install_js_1.installPluginFromNpmSpec)({
                            spec: effectiveSpec,
                            mode: "update",
                            dryRun: true,
                            dangerouslyForceUnsafeInstall: params.dangerouslyForceUnsafeInstall,
                            expectedPluginId: pluginId,
                            expectedIntegrity,
                            onIntegrityDrift: createPluginUpdateIntegrityDriftHandler({
                                pluginId,
                                dryRun: true,
                                logger,
                                onIntegrityDrift: params.onIntegrityDrift,
                            }),
                            logger,
                        })
                        : record.source === "clawhub"
                            ? await (0, clawhub_js_1.installPluginFromClawHub)({
                                spec: effectiveSpec ?? `clawhub:${record.clawhubPackage}`,
                                baseUrl: record.clawhubUrl,
                                mode: "update",
                                dryRun: true,
                                dangerouslyForceUnsafeInstall: params.dangerouslyForceUnsafeInstall,
                                expectedPluginId: pluginId,
                                logger,
                            })
                            : await (0, marketplace_js_1.installPluginFromMarketplace)({
                                marketplace: record.marketplaceSource,
                                plugin: record.marketplacePlugin,
                                mode: "update",
                                dryRun: true,
                                dangerouslyForceUnsafeInstall: params.dangerouslyForceUnsafeInstall,
                                expectedPluginId: pluginId,
                                logger,
                            });
            }
            catch (err) {
                outcomes.push({
                    pluginId,
                    status: "error",
                    message: `Failed to check ${pluginId}: ${String(err)}`,
                });
                continue;
            }
            if (!probe.ok) {
                outcomes.push({
                    pluginId,
                    status: "error",
                    message: record.source === "npm"
                        ? formatNpmInstallFailure({
                            pluginId,
                            spec: effectiveSpec,
                            phase: "check",
                            result: probe,
                        })
                        : record.source === "clawhub"
                            ? formatClawHubInstallFailure({
                                pluginId,
                                spec: effectiveSpec ?? `clawhub:${record.clawhubPackage}`,
                                phase: "check",
                                error: probe.error,
                            })
                            : formatMarketplaceInstallFailure({
                                pluginId,
                                marketplaceSource: record.marketplaceSource,
                                marketplacePlugin: record.marketplacePlugin,
                                phase: "check",
                                error: probe.error,
                            }),
                });
                continue;
            }
            const nextVersion = probe.version ?? "unknown";
            const currentLabel = currentVersion ?? "unknown";
            if (currentVersion && probe.version && currentVersion === probe.version) {
                outcomes.push({
                    pluginId,
                    status: "unchanged",
                    currentVersion: currentVersion ?? undefined,
                    nextVersion: probe.version ?? undefined,
                    message: `${pluginId} is up to date (${currentLabel}).`,
                });
            }
            else {
                outcomes.push({
                    pluginId,
                    status: "updated",
                    currentVersion: currentVersion ?? undefined,
                    nextVersion: probe.version ?? undefined,
                    message: `Would update ${pluginId}: ${currentLabel} -> ${nextVersion}.`,
                });
            }
            continue;
        }
        let result;
        try {
            result =
                record.source === "npm"
                    ? await (0, install_js_1.installPluginFromNpmSpec)({
                        spec: effectiveSpec,
                        mode: "update",
                        dangerouslyForceUnsafeInstall: params.dangerouslyForceUnsafeInstall,
                        expectedPluginId: pluginId,
                        expectedIntegrity,
                        onIntegrityDrift: createPluginUpdateIntegrityDriftHandler({
                            pluginId,
                            dryRun: false,
                            logger,
                            onIntegrityDrift: params.onIntegrityDrift,
                        }),
                        logger,
                    })
                    : record.source === "clawhub"
                        ? await (0, clawhub_js_1.installPluginFromClawHub)({
                            spec: effectiveSpec ?? `clawhub:${record.clawhubPackage}`,
                            baseUrl: record.clawhubUrl,
                            mode: "update",
                            dangerouslyForceUnsafeInstall: params.dangerouslyForceUnsafeInstall,
                            expectedPluginId: pluginId,
                            logger,
                        })
                        : await (0, marketplace_js_1.installPluginFromMarketplace)({
                            marketplace: record.marketplaceSource,
                            plugin: record.marketplacePlugin,
                            mode: "update",
                            dangerouslyForceUnsafeInstall: params.dangerouslyForceUnsafeInstall,
                            expectedPluginId: pluginId,
                            logger,
                        });
        }
        catch (err) {
            outcomes.push({
                pluginId,
                status: "error",
                message: `Failed to update ${pluginId}: ${String(err)}`,
            });
            continue;
        }
        if (!result.ok) {
            outcomes.push({
                pluginId,
                status: "error",
                message: record.source === "npm"
                    ? formatNpmInstallFailure({
                        pluginId,
                        spec: effectiveSpec,
                        phase: "update",
                        result: result,
                    })
                    : record.source === "clawhub"
                        ? formatClawHubInstallFailure({
                            pluginId,
                            spec: effectiveSpec ?? `clawhub:${record.clawhubPackage}`,
                            phase: "update",
                            error: result.error,
                        })
                        : formatMarketplaceInstallFailure({
                            pluginId,
                            marketplaceSource: record.marketplaceSource,
                            marketplacePlugin: record.marketplacePlugin,
                            phase: "update",
                            error: result.error,
                        }),
            });
            continue;
        }
        const resolvedPluginId = result.pluginId;
        if (resolvedPluginId !== pluginId) {
            next = migratePluginConfigId(next, pluginId, resolvedPluginId);
        }
        const nextVersion = result.version ?? (await (0, package_update_utils_js_1.readInstalledPackageVersion)(result.targetDir));
        if (record.source === "npm") {
            next = (0, installs_js_1.recordPluginInstall)(next, {
                pluginId: resolvedPluginId,
                source: "npm",
                spec: effectiveSpec,
                installPath: result.targetDir,
                version: nextVersion,
                ...(0, installs_js_1.buildNpmResolutionInstallFields)(result.npmResolution),
            });
        }
        else if (record.source === "clawhub") {
            const clawhubResult = result;
            next = (0, installs_js_1.recordPluginInstall)(next, {
                pluginId: resolvedPluginId,
                source: "clawhub",
                spec: effectiveSpec ?? record.spec ?? `clawhub:${record.clawhubPackage}`,
                installPath: result.targetDir,
                version: nextVersion,
                integrity: clawhubResult.clawhub.integrity,
                resolvedAt: clawhubResult.clawhub.resolvedAt,
                clawhubUrl: clawhubResult.clawhub.clawhubUrl,
                clawhubPackage: clawhubResult.clawhub.clawhubPackage,
                clawhubFamily: clawhubResult.clawhub.clawhubFamily,
                clawhubChannel: clawhubResult.clawhub.clawhubChannel,
            });
        }
        else {
            const marketplaceResult = result;
            next = (0, installs_js_1.recordPluginInstall)(next, {
                pluginId: resolvedPluginId,
                source: "marketplace",
                installPath: result.targetDir,
                version: nextVersion,
                marketplaceName: marketplaceResult.marketplaceName ?? record.marketplaceName,
                marketplaceSource: record.marketplaceSource,
                marketplacePlugin: record.marketplacePlugin,
            });
        }
        changed = true;
        const currentLabel = currentVersion ?? "unknown";
        const nextLabel = nextVersion ?? "unknown";
        if (currentVersion && nextVersion && currentVersion === nextVersion) {
            outcomes.push({
                pluginId,
                status: "unchanged",
                currentVersion: currentVersion ?? undefined,
                nextVersion: nextVersion ?? undefined,
                message: `${pluginId} already at ${currentLabel}.`,
            });
        }
        else {
            outcomes.push({
                pluginId,
                status: "updated",
                currentVersion: currentVersion ?? undefined,
                nextVersion: nextVersion ?? undefined,
                message: `Updated ${pluginId}: ${currentLabel} -> ${nextLabel}.`,
            });
        }
    }
    return { config: next, changed, outcomes };
}
async function syncPluginsForUpdateChannel(params) {
    const env = params.env ?? process.env;
    const summary = {
        switchedToBundled: [],
        switchedToNpm: [],
        warnings: [],
        errors: [],
    };
    const bundled = (0, bundled_sources_js_1.resolveBundledPluginSources)({
        workspaceDir: params.workspaceDir,
        env,
    });
    if (bundled.size === 0) {
        return { config: params.config, changed: false, summary };
    }
    let next = params.config;
    const loadHelpers = buildLoadPathHelpers(next.plugins?.load?.paths ?? [], env);
    const installs = next.plugins?.installs ?? {};
    let changed = false;
    if (params.channel === "dev") {
        for (const [pluginId, record] of Object.entries(installs)) {
            const bundledInfo = bundled.get(pluginId);
            if (!bundledInfo) {
                continue;
            }
            loadHelpers.addPath(bundledInfo.localPath);
            const alreadyBundled = record.source === "path" && pathsEqual(record.sourcePath, bundledInfo.localPath, env);
            if (alreadyBundled) {
                continue;
            }
            next = (0, installs_js_1.recordPluginInstall)(next, {
                pluginId,
                source: "path",
                sourcePath: bundledInfo.localPath,
                installPath: bundledInfo.localPath,
                spec: record.spec ?? bundledInfo.npmSpec,
                version: record.version,
            });
            summary.switchedToBundled.push(pluginId);
            changed = true;
        }
    }
    else {
        for (const [pluginId, record] of Object.entries(installs)) {
            const bundledInfo = bundled.get(pluginId);
            if (!bundledInfo) {
                continue;
            }
            if (record.source === "npm") {
                loadHelpers.removePath(bundledInfo.localPath);
                continue;
            }
            if (record.source !== "path") {
                continue;
            }
            if (!pathsEqual(record.sourcePath, bundledInfo.localPath, env)) {
                continue;
            }
            // Keep explicit bundled installs on release channels. Replacing them with
            // npm installs can reintroduce duplicate-id shadowing and packaging drift.
            loadHelpers.addPath(bundledInfo.localPath);
            const alreadyBundled = record.source === "path" &&
                pathsEqual(record.sourcePath, bundledInfo.localPath, env) &&
                pathsEqual(record.installPath, bundledInfo.localPath, env);
            if (alreadyBundled) {
                continue;
            }
            next = (0, installs_js_1.recordPluginInstall)(next, {
                pluginId,
                source: "path",
                sourcePath: bundledInfo.localPath,
                installPath: bundledInfo.localPath,
                spec: record.spec ?? bundledInfo.npmSpec,
                version: record.version,
            });
            changed = true;
        }
    }
    if (loadHelpers.changed) {
        next = {
            ...next,
            plugins: {
                ...next.plugins,
                load: {
                    ...next.plugins?.load,
                    paths: loadHelpers.paths,
                },
            },
        };
        changed = true;
    }
    return { config: next, changed, summary };
}
