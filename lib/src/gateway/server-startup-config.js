"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadGatewayStartupConfigSnapshot = loadGatewayStartupConfigSnapshot;
exports.createRuntimeSecretsActivator = createRuntimeSecretsActivator;
exports.assertValidGatewayStartupConfigSnapshot = assertValidGatewayStartupConfigSnapshot;
exports.prepareGatewayStartupConfig = prepareGatewayStartupConfig;
const command_format_js_1 = require("../cli/command-format.js");
const config_js_1 = require("../config/config.js");
const issue_format_js_1 = require("../config/issue-format.js");
const plugin_auto_enable_js_1 = require("../config/plugin-auto-enable.js");
const env_js_1 = require("../infra/env.js");
const runtime_gateway_auth_surfaces_js_1 = require("../secrets/runtime-gateway-auth-surfaces.js");
const runtime_js_1 = require("../secrets/runtime.js");
const startup_auth_js_1 = require("./startup-auth.js");
async function loadGatewayStartupConfigSnapshot(params) {
    let configSnapshot = await (0, config_js_1.readConfigFileSnapshot)();
    if (configSnapshot.legacyIssues.length > 0 && config_js_1.isNixMode) {
        throw new Error("Legacy config entries detected while running in Nix mode. Update your Nix config to the latest schema and restart.");
    }
    if (configSnapshot.exists) {
        assertValidGatewayStartupConfigSnapshot(configSnapshot, { includeDoctorHint: true });
    }
    const autoEnable = params.minimalTestGateway
        ? { config: configSnapshot.config, changes: [] }
        : (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({ config: configSnapshot.config, env: process.env });
    if (autoEnable.changes.length === 0) {
        return configSnapshot;
    }
    try {
        await (0, config_js_1.writeConfigFile)(autoEnable.config);
        configSnapshot = await (0, config_js_1.readConfigFileSnapshot)();
        assertValidGatewayStartupConfigSnapshot(configSnapshot);
        params.log.info(`gateway: auto-enabled plugins:\n${autoEnable.changes.map((entry) => `- ${entry}`).join("\n")}`);
    }
    catch (err) {
        params.log.warn(`gateway: failed to persist plugin auto-enable changes: ${String(err)}`);
    }
    return configSnapshot;
}
function createRuntimeSecretsActivator(params) {
    let secretsDegraded = false;
    let secretsActivationTail = Promise.resolve();
    const prepareRuntimeSecretsSnapshot = params.prepareRuntimeSecretsSnapshot ?? runtime_js_1.prepareSecretsRuntimeSnapshot;
    const activateRuntimeSecretsSnapshot = params.activateRuntimeSecretsSnapshot ?? runtime_js_1.activateSecretsRuntimeSnapshot;
    const runWithSecretsActivationLock = async (operation) => {
        const run = secretsActivationTail.then(operation, operation);
        secretsActivationTail = run.then(() => undefined, () => undefined);
        return await run;
    };
    return async (config, activationParams) => await runWithSecretsActivationLock(async () => {
        try {
            const prepared = await prepareRuntimeSecretsSnapshot({
                config: pruneSkippedStartupSecretSurfaces(config),
            });
            if (activationParams.activate) {
                activateRuntimeSecretsSnapshot(prepared);
                logGatewayAuthSurfaceDiagnostics(prepared, params.logSecrets);
            }
            for (const warning of prepared.warnings) {
                params.logSecrets.warn(`[${warning.code}] ${warning.message}`);
            }
            if (secretsDegraded) {
                const recoveredMessage = "Secret resolution recovered; runtime remained on last-known-good during the outage.";
                params.logSecrets.info(`[SECRETS_RELOADER_RECOVERED] ${recoveredMessage}`);
                params.emitStateEvent("SECRETS_RELOADER_RECOVERED", recoveredMessage, prepared.config);
            }
            secretsDegraded = false;
            return prepared;
        }
        catch (err) {
            const details = String(err);
            if (!secretsDegraded) {
                params.logSecrets.error?.(`[SECRETS_RELOADER_DEGRADED] ${details}`);
                if (activationParams.reason !== "startup") {
                    params.emitStateEvent("SECRETS_RELOADER_DEGRADED", `Secret resolution failed; runtime remains on last-known-good snapshot. ${details}`, config);
                }
            }
            else {
                params.logSecrets.warn(`[SECRETS_RELOADER_DEGRADED] ${details}`);
            }
            secretsDegraded = true;
            if (activationParams.reason === "startup") {
                throw new Error(`Startup failed: required secrets are unavailable. ${details}`, {
                    cause: err,
                });
            }
            throw err;
        }
    });
}
function assertValidGatewayStartupConfigSnapshot(snapshot, options = {}) {
    if (snapshot.valid) {
        return;
    }
    const issues = snapshot.issues.length > 0
        ? (0, issue_format_js_1.formatConfigIssueLines)(snapshot.issues, "", { normalizeRoot: true }).join("\n")
        : "Unknown validation issue.";
    const doctorHint = options.includeDoctorHint
        ? `\nRun "${(0, command_format_js_1.formatCliCommand)("openclaw doctor --fix")}" to repair, then retry.`
        : "";
    throw new Error(`Invalid config at ${snapshot.path}.\n${issues}${doctorHint}`);
}
async function prepareGatewayStartupConfig(params) {
    assertValidGatewayStartupConfigSnapshot(params.configSnapshot);
    const runtimeConfig = (0, config_js_1.applyConfigOverrides)(params.configSnapshot.config);
    const startupPreflightConfig = applyGatewayAuthOverridesForStartupPreflight(runtimeConfig, {
        auth: params.authOverride,
        tailscale: params.tailscaleOverride,
    });
    const preflightConfig = (await params.activateRuntimeSecrets(startupPreflightConfig, {
        reason: "startup",
        activate: false,
    })).config;
    const preflightAuthOverride = typeof preflightConfig.gateway?.auth?.token === "string" ||
        typeof preflightConfig.gateway?.auth?.password === "string"
        ? {
            ...params.authOverride,
            ...(typeof preflightConfig.gateway?.auth?.token === "string"
                ? { token: preflightConfig.gateway.auth.token }
                : {}),
            ...(typeof preflightConfig.gateway?.auth?.password === "string"
                ? { password: preflightConfig.gateway.auth.password }
                : {}),
        }
        : params.authOverride;
    const authBootstrap = await (0, startup_auth_js_1.ensureGatewayStartupAuth)({
        cfg: runtimeConfig,
        env: process.env,
        authOverride: preflightAuthOverride,
        tailscaleOverride: params.tailscaleOverride,
        persist: true,
        baseHash: params.configSnapshot.hash,
    });
    const runtimeStartupConfig = applyGatewayAuthOverridesForStartupPreflight(authBootstrap.cfg, {
        auth: params.authOverride,
        tailscale: params.tailscaleOverride,
    });
    const activatedConfig = (await params.activateRuntimeSecrets(runtimeStartupConfig, {
        reason: "startup",
        activate: true,
    })).config;
    return {
        ...authBootstrap,
        cfg: activatedConfig,
    };
}
function pruneSkippedStartupSecretSurfaces(config) {
    const skipChannels = (0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_SKIP_CHANNELS) ||
        (0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_SKIP_PROVIDERS);
    if (!skipChannels || !config.channels) {
        return config;
    }
    return {
        ...config,
        channels: undefined,
    };
}
function logGatewayAuthSurfaceDiagnostics(prepared, logSecrets) {
    const states = (0, runtime_gateway_auth_surfaces_js_1.evaluateGatewayAuthSurfaceStates)({
        config: prepared.sourceConfig,
        defaults: prepared.sourceConfig.secrets?.defaults,
        env: process.env,
    });
    const inactiveWarnings = new Map();
    for (const warning of prepared.warnings) {
        if (warning.code !== "SECRETS_REF_IGNORED_INACTIVE_SURFACE") {
            continue;
        }
        inactiveWarnings.set(warning.path, warning.message);
    }
    for (const path of runtime_gateway_auth_surfaces_js_1.GATEWAY_AUTH_SURFACE_PATHS) {
        const state = states[path];
        if (!state.hasSecretRef) {
            continue;
        }
        const stateLabel = state.active ? "active" : "inactive";
        const inactiveDetails = !state.active && inactiveWarnings.get(path) ? inactiveWarnings.get(path) : undefined;
        const details = inactiveDetails ?? state.reason;
        logSecrets.info(`[SECRETS_GATEWAY_AUTH_SURFACE] ${path} is ${stateLabel}. ${details}`);
    }
}
function applyGatewayAuthOverridesForStartupPreflight(config, overrides) {
    if (!overrides.auth && !overrides.tailscale) {
        return config;
    }
    return {
        ...config,
        gateway: {
            ...config.gateway,
            auth: (0, startup_auth_js_1.mergeGatewayAuthConfig)(config.gateway?.auth, overrides.auth),
            tailscale: (0, startup_auth_js_1.mergeGatewayTailscaleConfig)(config.gateway?.tailscale, overrides.tailscale),
        },
    };
}
