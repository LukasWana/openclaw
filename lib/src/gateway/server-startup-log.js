"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.logGatewayStartup = logGatewayStartup;
const chalk_1 = __importDefault(require("chalk"));
const defaults_js_1 = require("../agents/defaults.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const logging_js_1 = require("../logging.js");
const dangerous_config_flags_js_1 = require("../security/dangerous-config-flags.js");
function logGatewayStartup(params) {
    const { provider: agentProvider, model: agentModel } = (0, model_selection_js_1.resolveConfiguredModelRef)({
        cfg: params.cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        defaultModel: defaults_js_1.DEFAULT_MODEL,
    });
    const modelRef = `${agentProvider}/${agentModel}`;
    params.log.info(`agent model: ${modelRef}`, {
        consoleMessage: `agent model: ${chalk_1.default.whiteBright(modelRef)}`,
    });
    const startupDurationMs = typeof params.startupStartedAt === "number" ? Date.now() - params.startupStartedAt : null;
    const startupDurationLabel = startupDurationMs == null ? null : `${(startupDurationMs / 1000).toFixed(1)}s`;
    params.log.info(`ready (${formatReadyDetails(params.loadedPluginIds, startupDurationLabel)})`);
    params.log.info(`log file: ${(0, logging_js_1.getResolvedLoggerSettings)().file}`);
    if (params.isNixMode) {
        params.log.info("gateway: running in Nix mode (config managed externally)");
    }
    const enabledDangerousFlags = (0, dangerous_config_flags_js_1.collectEnabledInsecureOrDangerousFlags)(params.cfg);
    if (enabledDangerousFlags.length > 0) {
        const warning = `security warning: dangerous config flags enabled: ${enabledDangerousFlags.join(", ")}. ` +
            "Run `openclaw security audit`.";
        params.log.warn(warning);
    }
}
function formatReadyDetails(loadedPluginIds, startupDurationLabel) {
    const pluginIds = [...new Set(loadedPluginIds.map((id) => id.trim()).filter(Boolean))].toSorted((a, b) => a.localeCompare(b));
    const pluginSummary = pluginIds.length === 0
        ? "0 plugins"
        : `${pluginIds.length} ${pluginIds.length === 1 ? "plugin" : "plugins"}: ${pluginIds.join(", ")}`;
    if (!startupDurationLabel) {
        return pluginSummary;
    }
    return pluginIds.length === 0
        ? `${pluginSummary}, ${startupDurationLabel}`
        : `${pluginSummary}; ${startupDurationLabel}`;
}
