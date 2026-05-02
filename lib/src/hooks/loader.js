"use strict";
/**
 * Dynamic loader for hook handlers
 *
 * Loads hook handlers from external modules based on configuration
 * and from directory-based discovery (bundled, managed, workspace)
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadInternalHooks = loadInternalHooks;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const errors_js_1 = require("../infra/errors.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const global_singleton_js_1 = require("../shared/global-singleton.js");
const ansi_js_1 = require("../terminal/ansi.js");
const config_js_1 = require("./config.js");
const import_url_js_1 = require("./import-url.js");
const internal_hooks_js_1 = require("./internal-hooks.js");
const legacy_config_js_1 = require("./legacy-config.js");
const module_loader_js_1 = require("./module-loader.js");
const workspace_js_1 = require("./workspace.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("hooks:loader");
const LOADED_INTERNAL_HOOK_REGISTRATIONS_KEY = Symbol.for("openclaw.loadedInternalHookRegistrations");
const loadedHookRegistrations = (0, global_singleton_js_1.resolveGlobalSingleton)(LOADED_INTERNAL_HOOK_REGISTRATIONS_KEY, () => []);
function safeLogValue(value) {
    return (0, ansi_js_1.sanitizeForLog)(value);
}
function maybeWarnTrustedHookSource(source) {
    if (source === "openclaw-workspace") {
        log.warn("Loading workspace hook code into the gateway process. Workspace hooks are trusted local code.");
        return;
    }
    if (source === "openclaw-managed") {
        log.warn("Loading managed hook code into the gateway process. Managed hooks are trusted local code.");
    }
}
function resetLoadedInternalHooks() {
    while (loadedHookRegistrations.length > 0) {
        const registration = loadedHookRegistrations.pop();
        if (!registration) {
            continue;
        }
        (0, internal_hooks_js_1.unregisterInternalHook)(registration.event, registration.handler);
    }
}
/**
 * Load and register all hook handlers
 *
 * Loads hooks from both:
 * 1. Directory-based discovery (bundled, managed, workspace)
 * 2. Legacy config handlers (backwards compatibility)
 *
 * @param cfg - OpenClaw configuration
 * @param workspaceDir - Workspace directory for hook discovery
 * @returns Number of handlers successfully loaded
 *
 * @example
 * ```ts
 * const config = await loadConfig();
 * const workspaceDir = resolveAgentWorkspaceDir(config, agentId);
 * const count = await loadInternalHooks(config, workspaceDir);
 * console.log(`Loaded ${count} hook handlers`);
 * ```
 */
async function loadInternalHooks(cfg, workspaceDir, opts) {
    resetLoadedInternalHooks();
    // Hooks are on by default; only skip when explicitly disabled.
    if (cfg.hooks?.internal?.enabled === false) {
        return 0;
    }
    let loadedCount = 0;
    // 1. Load hooks from directories (new system)
    try {
        const hookEntries = (0, workspace_js_1.loadWorkspaceHookEntries)(workspaceDir, {
            config: cfg,
            managedHooksDir: opts?.managedHooksDir,
            bundledHooksDir: opts?.bundledHooksDir,
        });
        // Filter by eligibility
        const eligible = hookEntries.filter((entry) => (0, config_js_1.shouldIncludeHook)({ entry, config: cfg }));
        for (const entry of eligible) {
            try {
                const hookBaseDir = resolveExistingRealpath(entry.hook.baseDir);
                if (!hookBaseDir) {
                    log.error(`Hook '${safeLogValue(entry.hook.name)}' base directory is no longer readable: ${safeLogValue(entry.hook.baseDir)}`);
                    continue;
                }
                const opened = await (0, boundary_file_read_js_1.openBoundaryFile)({
                    absolutePath: entry.hook.handlerPath,
                    rootPath: hookBaseDir,
                    boundaryLabel: "hook directory",
                });
                if (!opened.ok) {
                    log.error(`Hook '${safeLogValue(entry.hook.name)}' handler path fails boundary checks: ${safeLogValue(entry.hook.handlerPath)}`);
                    continue;
                }
                const safeHandlerPath = opened.path;
                node_fs_1.default.closeSync(opened.fd);
                maybeWarnTrustedHookSource(entry.hook.source);
                // Import handler module — only cache-bust mutable (workspace/managed) hooks
                const importUrl = (0, import_url_js_1.buildImportUrl)(safeHandlerPath, entry.hook.source);
                const mod = (await Promise.resolve(`${importUrl}`).then(s => __importStar(require(s))));
                // Get handler function (default or named export)
                const exportName = entry.metadata?.export ?? "default";
                const handler = (0, module_loader_js_1.resolveFunctionModuleExport)({
                    mod,
                    exportName,
                });
                if (!handler) {
                    log.error(`Handler '${safeLogValue(exportName)}' from ${safeLogValue(entry.hook.name)} is not a function`);
                    continue;
                }
                // Register for all events listed in metadata
                const events = entry.metadata?.events ?? [];
                if (events.length === 0) {
                    log.warn(`Hook '${safeLogValue(entry.hook.name)}' has no events defined in metadata`);
                    continue;
                }
                for (const event of events) {
                    (0, internal_hooks_js_1.registerInternalHook)(event, handler);
                    loadedHookRegistrations.push({ event, handler });
                }
                log.debug(`Registered hook: ${safeLogValue(entry.hook.name)} -> ${events.map((event) => safeLogValue(event)).join(", ")}${exportName !== "default" ? ` (export: ${safeLogValue(exportName)})` : ""}`);
                loadedCount++;
            }
            catch (err) {
                log.error(`Failed to load hook ${safeLogValue(entry.hook.name)}: ${safeLogValue((0, errors_js_1.formatErrorMessage)(err))}`);
            }
        }
    }
    catch (err) {
        log.error(`Failed to load directory-based hooks: ${safeLogValue((0, errors_js_1.formatErrorMessage)(err))}`);
    }
    // 2. Load legacy config handlers (backwards compatibility)
    const handlers = (0, legacy_config_js_1.getLegacyInternalHookHandlers)(cfg);
    for (const handlerConfig of handlers) {
        try {
            // Legacy handler paths: keep them workspace-relative.
            const rawModule = handlerConfig.module.trim();
            if (!rawModule) {
                log.error("Handler module path is empty");
                continue;
            }
            if (node_path_1.default.isAbsolute(rawModule)) {
                log.error(`Handler module path must be workspace-relative (got absolute path): ${safeLogValue(rawModule)}`);
                continue;
            }
            const baseDir = node_path_1.default.resolve(workspaceDir);
            const modulePath = node_path_1.default.resolve(baseDir, rawModule);
            const baseDirReal = resolveExistingRealpath(baseDir);
            if (!baseDirReal) {
                log.error(`Workspace directory is no longer readable while loading hooks: ${safeLogValue(baseDir)}`);
                continue;
            }
            const modulePathSafe = resolveExistingRealpath(modulePath);
            if (!modulePathSafe) {
                log.error(`Handler module path could not be resolved with realpath: ${safeLogValue(rawModule)}`);
                continue;
            }
            const rel = node_path_1.default.relative(baseDirReal, modulePathSafe);
            if (!rel || rel.startsWith("..") || node_path_1.default.isAbsolute(rel)) {
                log.error(`Handler module path must stay within workspaceDir: ${safeLogValue(rawModule)}`);
                continue;
            }
            const opened = await (0, boundary_file_read_js_1.openBoundaryFile)({
                absolutePath: modulePathSafe,
                rootPath: baseDirReal,
                boundaryLabel: "workspace directory",
            });
            if (!opened.ok) {
                log.error(`Handler module path fails boundary checks under workspaceDir: ${safeLogValue(rawModule)}`);
                continue;
            }
            const safeModulePath = opened.path;
            node_fs_1.default.closeSync(opened.fd);
            log.warn(`Loading legacy internal hook module from workspace path ${safeLogValue(rawModule)}. Legacy hook modules are trusted local code.`);
            // Legacy handlers are always workspace-relative, so use mtime-based cache busting
            const importUrl = (0, import_url_js_1.buildImportUrl)(safeModulePath, "openclaw-workspace");
            const mod = (await Promise.resolve(`${importUrl}`).then(s => __importStar(require(s))));
            // Get the handler function
            const exportName = handlerConfig.export ?? "default";
            const handler = (0, module_loader_js_1.resolveFunctionModuleExport)({
                mod,
                exportName,
            });
            if (!handler) {
                log.error(`Handler '${safeLogValue(exportName)}' from ${safeLogValue(modulePath)} is not a function`);
                continue;
            }
            (0, internal_hooks_js_1.registerInternalHook)(handlerConfig.event, handler);
            loadedHookRegistrations.push({ event: handlerConfig.event, handler });
            log.debug(`Registered hook (legacy): ${safeLogValue(handlerConfig.event)} -> ${safeLogValue(modulePath)}${exportName !== "default" ? `#${safeLogValue(exportName)}` : ""}`);
            loadedCount++;
        }
        catch (err) {
            log.error(`Failed to load hook handler from ${safeLogValue(handlerConfig.module)}: ${safeLogValue((0, errors_js_1.formatErrorMessage)(err))}`);
        }
    }
    return loadedCount;
}
function resolveExistingRealpath(value) {
    try {
        return node_fs_1.default.realpathSync(value);
    }
    catch {
        return null;
    }
}
