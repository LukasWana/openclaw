"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runServiceUninstall = runServiceUninstall;
exports.runServiceStart = runServiceStart;
exports.runServiceStop = runServiceStop;
exports.runServiceRestart = runServiceRestart;
const config_js_1 = require("../../config/config.js");
const issue_format_js_1 = require("../../config/issue-format.js");
const paths_js_1 = require("../../config/paths.js");
const service_audit_js_1 = require("../../daemon/service-audit.js");
const service_js_1 = require("../../daemon/service.js");
const systemd_hints_js_1 = require("../../daemon/systemd-hints.js");
const systemd_js_1 = require("../../daemon/systemd.js");
const credentials_js_1 = require("../../gateway/credentials.js");
const wsl_js_1 = require("../../infra/wsl.js");
const runtime_js_1 = require("../../runtime.js");
const gateway_token_drift_js_1 = require("./gateway-token-drift.js");
const response_js_1 = require("./response.js");
const shared_js_1 = require("./shared.js");
async function maybeAugmentSystemdHints(hints) {
    if (process.platform !== "linux") {
        return hints;
    }
    const systemdAvailable = await (0, systemd_js_1.isSystemdUserServiceAvailable)().catch(() => false);
    if (systemdAvailable) {
        return hints;
    }
    return [
        ...hints,
        ...(0, systemd_hints_js_1.renderSystemdUnavailableHints)({ wsl: await (0, wsl_js_1.isWSL)(), kind: "generic_unavailable" }),
    ];
}
function emitActionMessage(params) {
    params.emit(params.payload);
    if (!params.json && params.payload.message) {
        runtime_js_1.defaultRuntime.log(params.payload.message);
    }
}
async function handleServiceNotLoaded(params) {
    const hints = (0, shared_js_1.filterContainerGenericHints)(await maybeAugmentSystemdHints(params.renderStartHints()));
    params.emit({
        ok: true,
        result: "not-loaded",
        message: `${params.serviceNoun} service ${params.service.notLoadedText}.`,
        hints,
        service: (0, response_js_1.buildDaemonServiceSnapshot)(params.service, params.loaded),
    });
    if (!params.json) {
        runtime_js_1.defaultRuntime.log(`${params.serviceNoun} service ${params.service.notLoadedText}.`);
        for (const hint of hints) {
            runtime_js_1.defaultRuntime.log(`Start with: ${hint}`);
        }
    }
}
async function resolveServiceLoadedOrFail(params) {
    try {
        return await params.service.isLoaded({ env: process.env });
    }
    catch (err) {
        params.fail(`${params.serviceNoun} service check failed: ${String(err)}`);
        return null;
    }
}
/**
 * Best-effort config validation. Returns a string describing the issues if
 * config exists and is invalid, or null if config is valid/missing/unreadable.
 *
 * Note: This reads the config file snapshot in the current CLI environment.
 * Configs using env vars only available in the service context (launchd/systemd)
 * may produce false positives, but the check is intentionally best-effort —
 * a false positive here is safer than a crash on startup. (#35862)
 */
async function getConfigValidationError() {
    try {
        const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
        if (!snapshot.exists || snapshot.valid) {
            return null;
        }
        return snapshot.issues.length > 0
            ? (0, issue_format_js_1.formatConfigIssueLines)(snapshot.issues, "", { normalizeRoot: true }).join("\n")
            : "Unknown validation issue.";
    }
    catch {
        return null;
    }
}
async function runServiceUninstall(params) {
    const json = Boolean(params.opts?.json);
    const { stdout, emit, fail } = (0, response_js_1.createDaemonActionContext)({ action: "uninstall", json });
    if ((0, paths_js_1.resolveIsNixMode)(process.env)) {
        fail("Nix mode detected; service uninstall is disabled.");
        return;
    }
    let loaded = false;
    try {
        loaded = await params.service.isLoaded({ env: process.env });
    }
    catch {
        loaded = false;
    }
    if (loaded && params.stopBeforeUninstall) {
        try {
            await params.service.stop({ env: process.env, stdout });
        }
        catch {
            // Best-effort stop; final loaded check gates success when enabled.
        }
    }
    try {
        await params.service.uninstall({ env: process.env, stdout });
    }
    catch (err) {
        fail(`${params.serviceNoun} uninstall failed: ${String(err)}`);
        return;
    }
    loaded = false;
    try {
        loaded = await params.service.isLoaded({ env: process.env });
    }
    catch {
        loaded = false;
    }
    if (loaded && params.assertNotLoadedAfterUninstall) {
        fail(`${params.serviceNoun} service still loaded after uninstall.`);
        return;
    }
    emit({
        ok: true,
        result: "uninstalled",
        service: (0, response_js_1.buildDaemonServiceSnapshot)(params.service, loaded),
    });
}
async function runServiceStart(params) {
    const json = Boolean(params.opts?.json);
    const { stdout, emit, fail } = (0, response_js_1.createDaemonActionContext)({ action: "start", json });
    const loaded = await resolveServiceLoadedOrFail({
        serviceNoun: params.serviceNoun,
        service: params.service,
        fail,
    });
    if (loaded === null) {
        return;
    }
    // Pre-flight config validation (#35862) — run for both loaded and not-loaded
    // to prevent launching from invalid config in any start path.
    {
        const configError = await getConfigValidationError();
        if (configError) {
            fail(`${params.serviceNoun} aborted: config is invalid.\n${configError}\nFix the config and retry, or run "openclaw doctor" to repair.`);
            return;
        }
    }
    if (!loaded) {
        try {
            const handled = await params.onNotLoaded?.({ json, stdout, fail });
            if (handled) {
                emit({
                    ok: true,
                    result: handled.result,
                    message: handled.message,
                    warnings: handled.warnings,
                    service: (0, response_js_1.buildDaemonServiceSnapshot)(params.service, handled.loaded ?? false),
                });
                if (!json && handled.message) {
                    runtime_js_1.defaultRuntime.log(handled.message);
                }
                return;
            }
        }
        catch (err) {
            const hints = params.renderStartHints();
            fail(`${params.serviceNoun} start failed: ${String(err)}`, hints);
            return;
        }
    }
    try {
        const startResult = await (0, service_js_1.startGatewayService)(params.service, { env: process.env, stdout });
        if (startResult.outcome === "missing-install") {
            await handleServiceNotLoaded({
                serviceNoun: params.serviceNoun,
                service: params.service,
                loaded: startResult.state.loaded,
                renderStartHints: params.renderStartHints,
                json,
                emit,
            });
            return;
        }
        if (startResult.outcome === "scheduled") {
            const restartStatus = (0, service_js_1.describeGatewayServiceRestart)(params.serviceNoun, {
                outcome: "scheduled",
            });
            emitActionMessage({
                json,
                emit,
                payload: {
                    ok: true,
                    result: "scheduled",
                    message: restartStatus.message,
                    service: (0, response_js_1.buildDaemonServiceSnapshot)(params.service, startResult.state.loaded),
                },
            });
            return;
        }
        emit({
            ok: true,
            result: "started",
            service: (0, response_js_1.buildDaemonServiceSnapshot)(params.service, startResult.state.loaded),
        });
    }
    catch (err) {
        const hints = params.renderStartHints();
        fail(`${params.serviceNoun} start failed: ${String(err)}`, hints);
        return;
    }
}
async function runServiceStop(params) {
    const json = Boolean(params.opts?.json);
    const { stdout, emit, fail } = (0, response_js_1.createDaemonActionContext)({ action: "stop", json });
    const loaded = await resolveServiceLoadedOrFail({
        serviceNoun: params.serviceNoun,
        service: params.service,
        fail,
    });
    if (loaded === null) {
        return;
    }
    if (!loaded) {
        try {
            const handled = await params.onNotLoaded?.({ json, stdout, fail });
            if (handled) {
                emit({
                    ok: true,
                    result: handled.result,
                    message: handled.message,
                    warnings: handled.warnings,
                    service: (0, response_js_1.buildDaemonServiceSnapshot)(params.service, false),
                });
                if (!json && handled.message) {
                    runtime_js_1.defaultRuntime.log(handled.message);
                }
                return;
            }
        }
        catch (err) {
            fail(`${params.serviceNoun} stop failed: ${String(err)}`);
            return;
        }
        emit({
            ok: true,
            result: "not-loaded",
            message: `${params.serviceNoun} service ${params.service.notLoadedText}.`,
            service: (0, response_js_1.buildDaemonServiceSnapshot)(params.service, loaded),
        });
        if (!json) {
            runtime_js_1.defaultRuntime.log(`${params.serviceNoun} service ${params.service.notLoadedText}.`);
        }
        return;
    }
    try {
        await params.service.stop({ env: process.env, stdout });
    }
    catch (err) {
        fail(`${params.serviceNoun} stop failed: ${String(err)}`);
        return;
    }
    let stopped = false;
    try {
        stopped = await params.service.isLoaded({ env: process.env });
    }
    catch {
        stopped = false;
    }
    emit({
        ok: true,
        result: "stopped",
        service: (0, response_js_1.buildDaemonServiceSnapshot)(params.service, stopped),
    });
}
async function runServiceRestart(params) {
    const json = Boolean(params.opts?.json);
    const { stdout, emit, fail } = (0, response_js_1.createDaemonActionContext)({ action: "restart", json });
    const warnings = [];
    let handledRecovery = null;
    let recoveredLoadedState = null;
    const emitScheduledRestart = (restartStatus, serviceLoaded) => {
        emitActionMessage({
            json,
            emit,
            payload: {
                ok: true,
                result: restartStatus.daemonActionResult,
                message: restartStatus.message,
                service: (0, response_js_1.buildDaemonServiceSnapshot)(params.service, serviceLoaded),
                warnings: warnings.length ? warnings : undefined,
            },
        });
        return true;
    };
    const loaded = await resolveServiceLoadedOrFail({
        serviceNoun: params.serviceNoun,
        service: params.service,
        fail,
    });
    if (loaded === null) {
        return false;
    }
    // Pre-flight config validation: check before any restart action (including
    // onNotLoaded which may send SIGUSR1 to an unmanaged process). (#35862)
    {
        const configError = await getConfigValidationError();
        if (configError) {
            fail(`${params.serviceNoun} aborted: config is invalid.\n${configError}\nFix the config and retry, or run "openclaw doctor" to repair.`);
            return false;
        }
    }
    if (!loaded) {
        try {
            handledRecovery = (await params.onNotLoaded?.({ json, stdout, fail })) ?? null;
        }
        catch (err) {
            fail(`${params.serviceNoun} restart failed: ${String(err)}`);
            return false;
        }
        if (!handledRecovery) {
            await handleServiceNotLoaded({
                serviceNoun: params.serviceNoun,
                service: params.service,
                loaded,
                renderStartHints: params.renderStartHints,
                json,
                emit,
            });
            return false;
        }
        if (handledRecovery.warnings?.length) {
            warnings.push(...handledRecovery.warnings);
        }
        recoveredLoadedState = handledRecovery.loaded ?? null;
    }
    if (loaded && params.checkTokenDrift) {
        // Check for token drift before restart (service token vs config token)
        try {
            const command = await params.service.readCommand(process.env);
            const serviceToken = command?.environment?.OPENCLAW_GATEWAY_TOKEN;
            const cfg = await (0, config_js_1.readBestEffortConfig)();
            const driftEnv = {
                ...process.env,
                ...command?.environment,
            };
            const configToken = await (0, gateway_token_drift_js_1.resolveGatewayTokenForDriftCheck)({ cfg, env: driftEnv });
            const driftIssue = (0, service_audit_js_1.checkTokenDrift)({ serviceToken, configToken });
            if (driftIssue) {
                const warning = driftIssue.detail
                    ? `${driftIssue.message} ${driftIssue.detail}`
                    : driftIssue.message;
                warnings.push(warning);
                if (!json) {
                    runtime_js_1.defaultRuntime.log(`\n⚠️  ${driftIssue.message}`);
                    if (driftIssue.detail) {
                        runtime_js_1.defaultRuntime.log(`   ${driftIssue.detail}\n`);
                    }
                }
            }
        }
        catch (err) {
            if ((0, credentials_js_1.isGatewaySecretRefUnavailableError)(err, "gateway.auth.token")) {
                const warning = "Unable to verify gateway token drift: gateway.auth.token SecretRef is configured but unavailable in this command path.";
                warnings.push(warning);
                if (!json) {
                    runtime_js_1.defaultRuntime.log(`\n⚠️  ${warning}\n`);
                }
            }
        }
    }
    try {
        let restartResult = { outcome: "completed" };
        if (loaded) {
            restartResult = await params.service.restart({ env: process.env, stdout });
        }
        let restartStatus = (0, service_js_1.describeGatewayServiceRestart)(params.serviceNoun, restartResult);
        if (restartStatus.scheduled) {
            return emitScheduledRestart(restartStatus, loaded || recoveredLoadedState === true);
        }
        if (params.postRestartCheck) {
            const postRestartResult = await params.postRestartCheck({ json, stdout, warnings, fail });
            if (postRestartResult) {
                restartStatus = (0, service_js_1.describeGatewayServiceRestart)(params.serviceNoun, postRestartResult);
                if (restartStatus.scheduled) {
                    return emitScheduledRestart(restartStatus, loaded || recoveredLoadedState === true);
                }
            }
        }
        let restarted = loaded;
        if (loaded) {
            try {
                restarted = await params.service.isLoaded({ env: process.env });
            }
            catch {
                restarted = true;
            }
        }
        else if (recoveredLoadedState !== null) {
            restarted = recoveredLoadedState;
        }
        emit({
            ok: true,
            result: "restarted",
            message: handledRecovery?.message,
            service: (0, response_js_1.buildDaemonServiceSnapshot)(params.service, restarted),
            warnings: warnings.length ? warnings : undefined,
        });
        if (!json && handledRecovery?.message) {
            runtime_js_1.defaultRuntime.log(handledRecovery.message);
        }
        return true;
    }
    catch (err) {
        const hints = params.renderStartHints();
        fail(`${params.serviceNoun} restart failed: ${String(err)}`, hints);
        return false;
    }
}
