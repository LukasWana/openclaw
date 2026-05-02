"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatTimeAgo = exports.formatDurationPrecise = void 0;
exports.resolveStatusUpdateChannelInfo = resolveStatusUpdateChannelInfo;
exports.buildStatusUpdateSurface = buildStatusUpdateSurface;
exports.formatStatusDashboardValue = formatStatusDashboardValue;
exports.formatStatusTailscaleValue = formatStatusTailscaleValue;
exports.formatStatusServiceValue = formatStatusServiceValue;
exports.resolveStatusDashboardUrl = resolveStatusDashboardUrl;
exports.buildStatusOverviewRows = buildStatusOverviewRows;
exports.buildStatusOverviewSurfaceRows = buildStatusOverviewSurfaceRows;
exports.formatGatewayAuthUsed = formatGatewayAuthUsed;
exports.formatGatewaySelfSummary = formatGatewaySelfSummary;
exports.buildGatewayStatusSummaryParts = buildGatewayStatusSummaryParts;
exports.buildStatusGatewaySurfaceValues = buildStatusGatewaySurfaceValues;
exports.buildGatewayStatusJsonPayload = buildGatewayStatusJsonPayload;
exports.redactSecrets = redactSecrets;
const config_js_1 = require("../../config/config.js");
const control_ui_links_js_1 = require("../../gateway/control-ui-links.js");
const format_duration_ts_1 = require("../../infra/format-time/format-duration.ts");
const update_channels_js_1 = require("../../infra/update-channels.js");
const update_check_js_1 = require("../../infra/update-check.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const status_update_js_1 = require("../status.update.js");
var format_duration_ts_2 = require("../../infra/format-time/format-duration.ts");
Object.defineProperty(exports, "formatDurationPrecise", { enumerable: true, get: function () { return format_duration_ts_2.formatDurationPrecise; } });
var format_relative_ts_1 = require("../../infra/format-time/format-relative.ts");
Object.defineProperty(exports, "formatTimeAgo", { enumerable: true, get: function () { return format_relative_ts_1.formatTimeAgo; } });
function resolveStatusUpdateChannelInfo(params) {
    return (0, update_channels_js_1.resolveUpdateChannelDisplay)({
        configChannel: (0, update_channels_js_1.normalizeUpdateChannel)(params.updateConfigChannel),
        installKind: params.update.installKind ?? "unknown",
        gitTag: params.update.git?.tag ?? null,
        gitBranch: params.update.git?.branch ?? null,
    });
}
function buildStatusUpdateSurface(params) {
    const channelInfo = resolveStatusUpdateChannelInfo({
        updateConfigChannel: params.updateConfigChannel,
        update: params.update,
    });
    return {
        channelInfo,
        channelLabel: channelInfo.label,
        gitLabel: (0, update_check_js_1.formatGitInstallLabel)(params.update),
        updateLine: (0, status_update_js_1.formatUpdateOneLiner)(params.update).replace(/^Update:\s*/i, ""),
        updateAvailable: (0, status_update_js_1.resolveUpdateAvailability)(params.update).available,
    };
}
function formatStatusDashboardValue(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    return trimmed && trimmed.length > 0 ? trimmed : "disabled";
}
function formatStatusTailscaleValue(params) {
    const decorateOff = params.decorateOff ?? ((value) => value);
    const decorateWarn = params.decorateWarn ?? ((value) => value);
    if (params.tailscaleMode === "off") {
        const suffix = [
            params.includeBackendStateWhenOff && params.backendState ? params.backendState : null,
            params.includeDnsNameWhenOff && params.dnsName ? params.dnsName : null,
        ]
            .filter(Boolean)
            .join(" · ");
        return decorateOff(suffix ? `off · ${suffix}` : "off");
    }
    if (params.dnsName && params.httpsUrl) {
        const parts = [
            params.tailscaleMode,
            params.includeBackendStateWhenOn ? (params.backendState ?? "unknown") : null,
            params.dnsName,
            params.httpsUrl,
        ].filter(Boolean);
        return parts.join(" · ");
    }
    const parts = [
        params.tailscaleMode,
        params.includeBackendStateWhenOn ? (params.backendState ?? "unknown") : null,
        "magicdns unknown",
    ].filter(Boolean);
    return decorateWarn(parts.join(" · "));
}
function formatStatusServiceValue(params) {
    if (!params.installed) {
        return `${params.label} not installed`;
    }
    const installedPrefix = params.managedByOpenClaw ? "installed · " : "";
    const runtimeSuffix = params.runtimeShort
        ? ` · ${params.runtimeShort}`
        : [
            params.runtimeStatus ? ` · ${params.runtimeStatus}` : "",
            params.runtimePid ? ` (pid ${params.runtimePid})` : "",
        ].join("");
    return `${params.label} ${installedPrefix}${params.loadedText}${runtimeSuffix}`;
}
function resolveStatusDashboardUrl(params) {
    if (!(params.cfg.gateway?.controlUi?.enabled ?? true)) {
        return null;
    }
    return (0, control_ui_links_js_1.resolveControlUiLinks)({
        port: (0, config_js_1.resolveGatewayPort)(params.cfg),
        bind: params.cfg.gateway?.bind,
        customBindHost: params.cfg.gateway?.customBindHost,
        basePath: params.cfg.gateway?.controlUi?.basePath,
    }).httpUrl;
}
function buildStatusOverviewRows(params) {
    const rows = [...(params.prefixRows ?? [])];
    rows.push({ Item: "Dashboard", Value: params.dashboardValue }, { Item: "Tailscale", Value: params.tailscaleValue }, { Item: "Channel", Value: params.channelLabel });
    if (params.gitLabel) {
        rows.push({ Item: "Git", Value: params.gitLabel });
    }
    rows.push({ Item: "Update", Value: params.updateValue }, { Item: "Gateway", Value: params.gatewayValue });
    if (params.gatewayAuthWarning) {
        rows.push({
            Item: "Gateway auth warning",
            Value: params.gatewayAuthWarning,
        });
    }
    rows.push(...(params.middleRows ?? []));
    if (params.gatewaySelfValue != null) {
        rows.push({ Item: "Gateway self", Value: params.gatewaySelfValue });
    }
    rows.push({ Item: "Gateway service", Value: params.gatewayServiceValue }, { Item: "Node service", Value: params.nodeServiceValue }, { Item: "Agents", Value: params.agentsValue });
    rows.push(...(params.suffixRows ?? []));
    return rows;
}
function buildStatusOverviewSurfaceRows(params) {
    const updateSurface = buildStatusUpdateSurface({
        updateConfigChannel: params.cfg.update?.channel,
        update: params.update,
    });
    const { dashboardUrl, gatewayValue, gatewaySelfValue, gatewayServiceValue, nodeServiceValue } = buildStatusGatewaySurfaceValues({
        cfg: params.cfg,
        gatewayMode: params.gatewayMode,
        remoteUrlMissing: params.remoteUrlMissing,
        gatewayConnection: params.gatewayConnection,
        gatewayReachable: params.gatewayReachable,
        gatewayProbe: params.gatewayProbe,
        gatewayProbeAuth: params.gatewayProbeAuth,
        gatewaySelf: params.gatewaySelf,
        gatewayService: params.gatewayService,
        nodeService: params.nodeService,
        nodeOnlyGateway: params.nodeOnlyGateway,
        decorateOk: params.decorateOk,
        decorateWarn: params.decorateWarn,
    });
    return buildStatusOverviewRows({
        prefixRows: params.prefixRows,
        dashboardValue: formatStatusDashboardValue(dashboardUrl),
        tailscaleValue: formatStatusTailscaleValue({
            tailscaleMode: params.tailscaleMode,
            dnsName: params.tailscaleDns,
            httpsUrl: params.tailscaleHttpsUrl,
            backendState: params.tailscaleBackendState,
            includeBackendStateWhenOff: params.includeBackendStateWhenOff,
            includeBackendStateWhenOn: params.includeBackendStateWhenOn,
            includeDnsNameWhenOff: params.includeDnsNameWhenOff,
            decorateOff: params.decorateTailscaleOff,
            decorateWarn: params.decorateTailscaleWarn,
        }),
        channelLabel: updateSurface.channelLabel,
        gitLabel: updateSurface.gitLabel,
        updateValue: params.updateValue ?? updateSurface.updateLine,
        gatewayValue,
        gatewayAuthWarning: params.gatewayAuthWarningValue !== undefined
            ? params.gatewayAuthWarningValue
            : params.gatewayProbeAuthWarning,
        middleRows: params.middleRows,
        gatewaySelfValue: params.gatewaySelfFallbackValue ?? gatewaySelfValue,
        gatewayServiceValue,
        nodeServiceValue,
        agentsValue: params.agentsValue,
        suffixRows: params.suffixRows,
    });
}
function formatGatewayAuthUsed(auth) {
    const hasToken = Boolean(auth?.token?.trim());
    const hasPassword = Boolean(auth?.password?.trim());
    if (hasToken && hasPassword) {
        return "token+password";
    }
    if (hasToken) {
        return "token";
    }
    if (hasPassword) {
        return "password";
    }
    return "none";
}
function formatGatewaySelfSummary(gatewaySelf) {
    return gatewaySelf?.host || gatewaySelf?.ip || gatewaySelf?.version || gatewaySelf?.platform
        ? [
            gatewaySelf.host ? gatewaySelf.host : null,
            gatewaySelf.ip ? `(${gatewaySelf.ip})` : null,
            gatewaySelf.version ? `app ${gatewaySelf.version}` : null,
            gatewaySelf.platform ? gatewaySelf.platform : null,
        ]
            .filter(Boolean)
            .join(" ")
        : null;
}
function buildGatewayStatusSummaryParts(params) {
    const targetText = params.remoteUrlMissing
        ? `fallback ${params.gatewayConnection.url}`
        : params.gatewayConnection.url;
    const targetTextWithSource = params.gatewayConnection.urlSource
        ? `${targetText} (${params.gatewayConnection.urlSource})`
        : targetText;
    const reachText = params.remoteUrlMissing
        ? "misconfigured (remote.url missing)"
        : params.gatewayReachable
            ? `reachable ${(0, format_duration_ts_1.formatDurationPrecise)(params.gatewayProbe?.connectLatencyMs ?? 0)}`
            : params.gatewayProbe?.error
                ? `unreachable (${params.gatewayProbe.error})`
                : "unreachable";
    const authText = params.gatewayReachable
        ? `auth ${formatGatewayAuthUsed(params.gatewayProbeAuth)}`
        : "";
    const modeLabel = `${params.gatewayMode}${params.remoteUrlMissing ? " (remote.url missing)" : ""}`;
    return {
        targetText,
        targetTextWithSource,
        reachText,
        authText,
        modeLabel,
    };
}
function buildStatusGatewaySurfaceValues(params) {
    const decorateOk = params.decorateOk ?? ((value) => value);
    const decorateWarn = params.decorateWarn ?? ((value) => value);
    const gatewaySummary = buildGatewayStatusSummaryParts({
        gatewayMode: params.gatewayMode,
        remoteUrlMissing: params.remoteUrlMissing,
        gatewayConnection: params.gatewayConnection,
        gatewayReachable: params.gatewayReachable,
        gatewayProbe: params.gatewayProbe,
        gatewayProbeAuth: params.gatewayProbeAuth,
    });
    const gatewaySelfValue = formatGatewaySelfSummary(params.gatewaySelf);
    const gatewayValue = params.nodeOnlyGateway?.gatewayValue ??
        `${gatewaySummary.modeLabel} · ${gatewaySummary.targetTextWithSource} · ${params.remoteUrlMissing
            ? decorateWarn(gatewaySummary.reachText)
            : params.gatewayReachable
                ? decorateOk(gatewaySummary.reachText)
                : decorateWarn(gatewaySummary.reachText)}${params.gatewayReachable &&
            !params.remoteUrlMissing &&
            gatewaySummary.authText &&
            gatewaySummary.authText.length > 0
            ? ` · ${gatewaySummary.authText}`
            : ""}${gatewaySelfValue ? ` · ${gatewaySelfValue}` : ""}`;
    return {
        dashboardUrl: resolveStatusDashboardUrl({ cfg: params.cfg }),
        gatewayValue,
        gatewaySelfValue,
        gatewayServiceValue: formatStatusServiceValue({
            label: params.gatewayService.label,
            installed: params.gatewayService.installed !== false,
            managedByOpenClaw: params.gatewayService.managedByOpenClaw,
            loadedText: params.gatewayService.loadedText,
            runtimeShort: params.gatewayService.runtimeShort,
            runtimeStatus: params.gatewayService.runtime?.status,
            runtimePid: params.gatewayService.runtime?.pid,
        }),
        nodeServiceValue: formatStatusServiceValue({
            label: params.nodeService.label,
            installed: params.nodeService.installed !== false,
            managedByOpenClaw: params.nodeService.managedByOpenClaw,
            loadedText: params.nodeService.loadedText,
            runtimeShort: params.nodeService.runtimeShort,
            runtimeStatus: params.nodeService.runtime?.status,
            runtimePid: params.nodeService.runtime?.pid,
        }),
    };
}
function buildGatewayStatusJsonPayload(params) {
    return {
        mode: params.gatewayMode,
        url: params.gatewayConnection.url,
        urlSource: params.gatewayConnection.urlSource,
        misconfigured: params.remoteUrlMissing,
        reachable: params.gatewayReachable,
        connectLatencyMs: params.gatewayProbe?.connectLatencyMs ?? null,
        self: params.gatewaySelf ?? null,
        error: params.gatewayProbe?.error ?? null,
        authWarning: params.gatewayProbeAuthWarning ?? null,
    };
}
function redactSecrets(text) {
    if (!text) {
        return text;
    }
    let out = text;
    out = out.replace(/(\b(?:access[_-]?token|refresh[_-]?token|token|password|secret|api[_-]?key)\b\s*[:=]\s*)("?)([^"\\s]+)("?)/gi, "$1$2***$4");
    out = out.replace(/\bBearer\s+[A-Za-z0-9._-]+\b/g, "Bearer ***");
    out = out.replace(/\bsk-[A-Za-z0-9]{10,}\b/g, "sk-***");
    return out;
}
