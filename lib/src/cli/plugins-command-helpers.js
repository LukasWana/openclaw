"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PREFERRED_CLAWHUB_FALLBACK_DECISION = exports.extractInstalledNpmPackageName = exports.extractInstalledNpmHookPackageName = void 0;
exports.resolveFileNpmSpecToLocalPath = resolveFileNpmSpecToLocalPath;
exports.applySlotSelectionForPlugin = applySlotSelectionForPlugin;
exports.createPluginInstallLogger = createPluginInstallLogger;
exports.createHookPackInstallLogger = createHookPackInstallLogger;
exports.enableInternalHookEntries = enableInternalHookEntries;
exports.formatPluginInstallWithHookFallbackError = formatPluginInstallWithHookFallbackError;
exports.logHookPackRestartHint = logHookPackRestartHint;
exports.logSlotWarnings = logSlotWarnings;
exports.buildPreferredClawHubSpec = buildPreferredClawHubSpec;
exports.decidePreferredClawHubFallback = decidePreferredClawHubFallback;
const npm_registry_spec_js_1 = require("../infra/npm-registry-spec.js");
const clawhub_js_1 = require("../plugins/clawhub.js");
const slots_js_1 = require("../plugins/slots.js");
const status_js_1 = require("../plugins/status.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const theme_js_1 = require("../terminal/theme.js");
var plugins_install_records_js_1 = require("./plugins-install-records.js");
Object.defineProperty(exports, "extractInstalledNpmHookPackageName", { enumerable: true, get: function () { return plugins_install_records_js_1.extractInstalledNpmHookPackageName; } });
Object.defineProperty(exports, "extractInstalledNpmPackageName", { enumerable: true, get: function () { return plugins_install_records_js_1.extractInstalledNpmPackageName; } });
function resolveFileNpmSpecToLocalPath(raw) {
    const trimmed = raw.trim();
    if (!(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed).startsWith("file:")) {
        return null;
    }
    const rest = trimmed.slice("file:".length);
    if (!rest) {
        return { ok: false, error: "unsupported file: spec: missing path" };
    }
    if (rest.startsWith("///")) {
        return { ok: true, path: rest.slice(2) };
    }
    if (rest.startsWith("//localhost/")) {
        return { ok: true, path: rest.slice("//localhost".length) };
    }
    if (rest.startsWith("//")) {
        return {
            ok: false,
            error: 'unsupported file: URL host (expected "file:<path>" or "file:///abs/path")',
        };
    }
    return { ok: true, path: rest };
}
function applySlotSelectionForPlugin(config, pluginId) {
    const report = (0, status_js_1.buildPluginDiagnosticsReport)({ config });
    const plugin = report.plugins.find((entry) => entry.id === pluginId);
    if (!plugin) {
        return { config, warnings: [] };
    }
    const result = (0, slots_js_1.applyExclusiveSlotSelection)({
        config,
        selectedId: plugin.id,
        selectedKind: plugin.kind,
        registry: report,
    });
    return { config: result.config, warnings: result.warnings };
}
function createPluginInstallLogger() {
    return {
        info: (msg) => runtime_js_1.defaultRuntime.log(msg),
        warn: (msg) => runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(msg)),
    };
}
function createHookPackInstallLogger() {
    return {
        info: (msg) => runtime_js_1.defaultRuntime.log(msg),
        warn: (msg) => runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(msg)),
    };
}
function enableInternalHookEntries(config, hookNames) {
    const entries = { ...config.hooks?.internal?.entries };
    for (const hookName of hookNames) {
        entries[hookName] = {
            ...entries[hookName],
            enabled: true,
        };
    }
    return {
        ...config,
        hooks: {
            ...config.hooks,
            internal: {
                ...config.hooks?.internal,
                enabled: true,
                entries,
            },
        },
    };
}
function formatPluginInstallWithHookFallbackError(pluginError, hookError) {
    return `${pluginError}\nAlso not a valid hook pack: ${hookError}`;
}
function logHookPackRestartHint() {
    runtime_js_1.defaultRuntime.log("Restart the gateway to load hooks.");
}
function logSlotWarnings(warnings) {
    if (warnings.length === 0) {
        return;
    }
    for (const warning of warnings) {
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(warning));
    }
}
function buildPreferredClawHubSpec(raw) {
    const parsed = (0, npm_registry_spec_js_1.parseRegistryNpmSpec)(raw);
    if (!parsed) {
        return null;
    }
    return `clawhub:${parsed.name}${parsed.selector ? `@${parsed.selector}` : ""}`;
}
exports.PREFERRED_CLAWHUB_FALLBACK_DECISION = {
    FALLBACK_TO_NPM: "fallback_to_npm",
    STOP: "stop",
};
function decidePreferredClawHubFallback(params) {
    if (params.code === clawhub_js_1.CLAWHUB_INSTALL_ERROR_CODE.PACKAGE_NOT_FOUND ||
        params.code === clawhub_js_1.CLAWHUB_INSTALL_ERROR_CODE.VERSION_NOT_FOUND) {
        return exports.PREFERRED_CLAWHUB_FALLBACK_DECISION.FALLBACK_TO_NPM;
    }
    return exports.PREFERRED_CLAWHUB_FALLBACK_DECISION.STOP;
}
