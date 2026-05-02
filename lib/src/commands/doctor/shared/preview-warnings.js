"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectDoctorPreviewWarnings = collectDoctorPreviewWarnings;
function hasRecord(value) {
    return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function hasChannels(cfg) {
    return hasRecord(cfg.channels);
}
function hasPlugins(cfg) {
    return hasRecord(cfg.plugins);
}
function hasPluginLoadPaths(cfg) {
    const plugins = cfg.plugins;
    if (!hasRecord(plugins)) {
        return false;
    }
    const load = plugins.load;
    return hasRecord(load) && Array.isArray(load.paths) && load.paths.length > 0;
}
function hasExplicitChannelPluginBlockerConfig(cfg) {
    if (cfg.plugins?.enabled === false) {
        return true;
    }
    const entries = cfg.plugins?.entries;
    if (!hasRecord(entries)) {
        return false;
    }
    return Object.values(entries).some((entry) => hasRecord(entry) && "enabled" in entry && entry.enabled === false);
}
function hasToolsBySenderKey(value) {
    if (Array.isArray(value)) {
        return value.some(hasToolsBySenderKey);
    }
    if (!hasRecord(value)) {
        return false;
    }
    if (hasRecord(value.toolsBySender)) {
        return true;
    }
    return Object.entries(value).some(([key, nested]) => key !== "toolsBySender" && hasToolsBySenderKey(nested));
}
function hasConfiguredSafeBins(cfg) {
    const globalExec = cfg.tools?.exec;
    if (hasRecord(globalExec) &&
        Array.isArray(globalExec.safeBins) &&
        globalExec.safeBins.length > 0) {
        return true;
    }
    return (cfg.agents?.list ?? []).some((agent) => {
        const agentExec = hasRecord(agent) && hasRecord(agent.tools) ? agent.tools.exec : undefined;
        return (hasRecord(agentExec) && Array.isArray(agentExec.safeBins) && agentExec.safeBins.length > 0);
    });
}
async function collectDoctorPreviewWarnings(params) {
    const warnings = [];
    const hasChannelConfig = hasChannels(params.cfg);
    const hasPluginConfig = hasPlugins(params.cfg);
    const channelPluginRuntime = hasChannelConfig && hasExplicitChannelPluginBlockerConfig(params.cfg)
        ? await Promise.resolve().then(() => __importStar(require("./channel-plugin-blockers.js")))
        : undefined;
    const channelPluginBlockerHits = channelPluginRuntime?.scanConfiguredChannelPluginBlockers(params.cfg, process.env) ?? [];
    if (channelPluginRuntime && channelPluginBlockerHits.length > 0) {
        warnings.push(channelPluginRuntime
            .collectConfiguredChannelPluginBlockerWarnings(channelPluginBlockerHits)
            .join("\n"));
    }
    if (hasChannelConfig) {
        const { collectChannelDoctorPreviewWarnings } = await Promise.resolve().then(() => __importStar(require("./channel-doctor.js")));
        const channelDoctorWarnings = await collectChannelDoctorPreviewWarnings({
            cfg: params.cfg,
            doctorFixCommand: params.doctorFixCommand,
        });
        if (channelDoctorWarnings.length > 0) {
            warnings.push(...channelDoctorWarnings);
        }
        const { collectOpenPolicyAllowFromWarnings, maybeRepairOpenPolicyAllowFrom } = await Promise.resolve().then(() => __importStar(require("./open-policy-allowfrom.js")));
        const allowFromScan = maybeRepairOpenPolicyAllowFrom(params.cfg);
        if (allowFromScan.changes.length > 0) {
            warnings.push(collectOpenPolicyAllowFromWarnings({
                changes: allowFromScan.changes,
                doctorFixCommand: params.doctorFixCommand,
            }).join("\n"));
        }
    }
    if (hasPluginConfig) {
        const { collectStalePluginConfigWarnings, isStalePluginAutoRepairBlocked, scanStalePluginConfig, } = await Promise.resolve().then(() => __importStar(require("./stale-plugin-config.js")));
        const stalePluginHits = scanStalePluginConfig(params.cfg, process.env);
        if (stalePluginHits.length > 0) {
            warnings.push(collectStalePluginConfigWarnings({
                hits: stalePluginHits,
                doctorFixCommand: params.doctorFixCommand,
                autoRepairBlocked: isStalePluginAutoRepairBlocked(params.cfg, process.env),
            }).join("\n"));
        }
    }
    if (hasPluginLoadPaths(params.cfg)) {
        const { collectBundledPluginLoadPathWarnings, scanBundledPluginLoadPathMigrations } = await Promise.resolve().then(() => __importStar(require("./bundled-plugin-load-paths.js")));
        const bundledPluginLoadPathHits = scanBundledPluginLoadPathMigrations(params.cfg, process.env);
        if (bundledPluginLoadPathHits.length > 0) {
            warnings.push(collectBundledPluginLoadPathWarnings({
                hits: bundledPluginLoadPathHits,
                doctorFixCommand: params.doctorFixCommand,
            }).join("\n"));
        }
    }
    if (hasChannelConfig) {
        const { collectChannelDoctorEmptyAllowlistExtraWarnings } = await Promise.resolve().then(() => __importStar(require("./channel-doctor.js")));
        const { scanEmptyAllowlistPolicyWarnings } = await Promise.resolve().then(() => __importStar(require("./empty-allowlist-scan.js")));
        const emptyAllowlistWarnings = scanEmptyAllowlistPolicyWarnings(params.cfg, {
            doctorFixCommand: params.doctorFixCommand,
            extraWarningsForAccount: collectChannelDoctorEmptyAllowlistExtraWarnings,
        }).filter((warning) => !(channelPluginRuntime?.isWarningBlockedByChannelPlugin(warning, channelPluginBlockerHits) ?? false));
        if (emptyAllowlistWarnings.length > 0) {
            const { sanitizeForLog } = await Promise.resolve().then(() => __importStar(require("../../../terminal/ansi.js")));
            warnings.push(emptyAllowlistWarnings.map((line) => sanitizeForLog(line)).join("\n"));
        }
    }
    if (hasToolsBySenderKey(params.cfg)) {
        const { collectLegacyToolsBySenderWarnings, scanLegacyToolsBySenderKeys } = await Promise.resolve().then(() => __importStar(require("./legacy-tools-by-sender.js")));
        const toolsBySenderHits = scanLegacyToolsBySenderKeys(params.cfg);
        if (toolsBySenderHits.length > 0) {
            warnings.push(collectLegacyToolsBySenderWarnings({
                hits: toolsBySenderHits,
                doctorFixCommand: params.doctorFixCommand,
            }).join("\n"));
        }
    }
    if (hasConfiguredSafeBins(params.cfg)) {
        const { collectExecSafeBinCoverageWarnings, collectExecSafeBinTrustedDirHintWarnings, scanExecSafeBinCoverage, scanExecSafeBinTrustedDirHints, } = await Promise.resolve().then(() => __importStar(require("./exec-safe-bins.js")));
        const safeBinCoverage = scanExecSafeBinCoverage(params.cfg);
        if (safeBinCoverage.length > 0) {
            warnings.push(collectExecSafeBinCoverageWarnings({
                hits: safeBinCoverage,
                doctorFixCommand: params.doctorFixCommand,
            }).join("\n"));
        }
        const safeBinTrustedDirHints = scanExecSafeBinTrustedDirHints(params.cfg);
        if (safeBinTrustedDirHints.length > 0) {
            warnings.push(collectExecSafeBinTrustedDirHintWarnings(safeBinTrustedDirHints).join("\n"));
        }
    }
    return warnings;
}
