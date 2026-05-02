"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logNonInteractiveOnboardingJson = logNonInteractiveOnboardingJson;
exports.logNonInteractiveOnboardingFailure = logNonInteractiveOnboardingFailure;
const runtime_js_1 = require("../../../runtime.js");
function logNonInteractiveOnboardingJson(params) {
    if (!params.opts.json) {
        return;
    }
    (0, runtime_js_1.writeRuntimeJson)(params.runtime, {
        ok: true,
        mode: params.mode,
        workspace: params.workspaceDir,
        authChoice: params.authChoice,
        gateway: params.gateway,
        installDaemon: Boolean(params.installDaemon),
        daemonInstall: params.daemonInstall,
        daemonRuntime: params.daemonRuntime,
        skipSkills: Boolean(params.skipSkills),
        skipHealth: Boolean(params.skipHealth),
    });
}
function formatGatewayRuntimeSummary(diagnostics) {
    const service = diagnostics?.service;
    if (!service?.runtimeStatus) {
        return undefined;
    }
    const parts = [service.runtimeStatus];
    if (typeof service.pid === "number") {
        parts.push(`pid ${service.pid}`);
    }
    if (service.state) {
        parts.push(`state ${service.state}`);
    }
    if (typeof service.lastExitStatus === "number") {
        parts.push(`last exit ${service.lastExitStatus}`);
    }
    if (service.lastExitReason) {
        parts.push(`reason ${service.lastExitReason}`);
    }
    return parts.join(", ");
}
function logNonInteractiveOnboardingFailure(params) {
    const hints = params.hints?.filter(Boolean) ?? [];
    const gatewayRuntime = formatGatewayRuntimeSummary(params.diagnostics);
    if (params.opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(params.runtime, {
            ok: false,
            mode: params.mode,
            phase: params.phase,
            message: params.message,
            detail: params.detail,
            gateway: params.gateway,
            installDaemon: Boolean(params.installDaemon),
            daemonInstall: params.daemonInstall,
            daemonRuntime: params.daemonRuntime,
            diagnostics: params.diagnostics,
            hints: hints.length > 0 ? hints : undefined,
        });
        return;
    }
    const lines = [
        params.message,
        params.detail ? `Last probe: ${params.detail}` : undefined,
        params.diagnostics?.service
            ? `Service: ${params.diagnostics.service.label} (${params.diagnostics.service.loaded ? params.diagnostics.service.loadedText : "not loaded"})`
            : undefined,
        gatewayRuntime ? `Runtime: ${gatewayRuntime}` : undefined,
        params.diagnostics?.lastGatewayError
            ? `Last gateway error: ${params.diagnostics.lastGatewayError}`
            : undefined,
        params.diagnostics?.inspectError
            ? `Diagnostics warning: ${params.diagnostics.inspectError}`
            : undefined,
        hints.length > 0 ? hints.join("\n") : undefined,
    ]
        .filter(Boolean)
        .join("\n");
    params.runtime.error(lines);
}
