"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runDaemonInstall = runDaemonInstall;
const node_startup_env_js_1 = require("../../bootstrap/node-startup-env.js");
const daemon_install_helpers_js_1 = require("../../commands/daemon-install-helpers.js");
const daemon_runtime_js_1 = require("../../commands/daemon-runtime.js");
const gateway_install_token_js_1 = require("../../commands/gateway-install-token.js");
const io_js_1 = require("../../config/io.js");
const paths_js_1 = require("../../config/paths.js");
const service_js_1 = require("../../daemon/service.js");
const systemd_js_1 = require("../../daemon/systemd.js");
const runtime_js_1 = require("../../runtime.js");
const command_format_js_1 = require("../command-format.js");
const response_js_1 = require("./response.js");
const shared_js_1 = require("./shared.js");
function mergeInstallInvocationEnv(params) {
    if (!params.existingServiceEnv || Object.keys(params.existingServiceEnv).length === 0) {
        return params.env;
    }
    return {
        ...params.existingServiceEnv,
        ...params.env,
    };
}
async function runDaemonInstall(opts) {
    const { json, stdout, warnings, emit, fail } = (0, shared_js_1.createDaemonInstallActionContext)(opts.json);
    if ((0, shared_js_1.failIfNixDaemonInstallMode)(fail)) {
        return;
    }
    const { snapshot: configSnapshot, writeOptions: configWriteOptions } = await (0, io_js_1.readConfigFileSnapshotForWrite)();
    const cfg = configSnapshot.valid ? configSnapshot.sourceConfig : configSnapshot.config;
    const portOverride = (0, shared_js_1.parsePort)(opts.port);
    if (opts.port !== undefined && portOverride === null) {
        fail("Invalid port");
        return;
    }
    const port = portOverride ?? (0, paths_js_1.resolveGatewayPort)(cfg);
    if (!Number.isFinite(port) || port <= 0) {
        fail("Invalid port");
        return;
    }
    const runtimeRaw = opts.runtime ? opts.runtime : daemon_runtime_js_1.DEFAULT_GATEWAY_DAEMON_RUNTIME;
    if (!(0, daemon_runtime_js_1.isGatewayDaemonRuntime)(runtimeRaw)) {
        fail('Invalid --runtime (use "node" or "bun")');
        return;
    }
    const service = (0, service_js_1.resolveGatewayService)();
    let loaded = false;
    let existingServiceEnv;
    try {
        loaded = await service.isLoaded({ env: process.env });
    }
    catch (err) {
        if ((0, systemd_js_1.isNonFatalSystemdInstallProbeError)(err)) {
            loaded = false;
        }
        else {
            fail(`Gateway service check failed: ${String(err)}`);
            return;
        }
    }
    if (loaded) {
        existingServiceEnv = (await service.readCommand(process.env).catch(() => null))?.environment;
    }
    const installEnv = mergeInstallInvocationEnv({
        env: process.env,
        existingServiceEnv,
    });
    if (loaded) {
        if (!opts.force) {
            if (await gatewayServiceNeedsAutoNodeExtraCaCertsRefresh({ service, env: process.env })) {
                const message = "Gateway service is missing the nvm TLS CA bundle; refreshing the install.";
                if (json) {
                    warnings.push(message);
                }
                else {
                    runtime_js_1.defaultRuntime.log(message);
                }
            }
            else {
                emit({
                    ok: true,
                    result: "already-installed",
                    message: `Gateway service already ${service.loadedText}.`,
                    service: (0, response_js_1.buildDaemonServiceSnapshot)(service, loaded),
                });
                if (!json) {
                    runtime_js_1.defaultRuntime.log(`Gateway service already ${service.loadedText}.`);
                    runtime_js_1.defaultRuntime.log(`Reinstall with: ${(0, command_format_js_1.formatCliCommand)("openclaw gateway install --force")}`);
                }
                return;
            }
        }
    }
    const tokenResolution = await (0, gateway_install_token_js_1.resolveGatewayInstallToken)({
        config: cfg,
        configSnapshot,
        configWriteOptions,
        env: installEnv,
        explicitToken: opts.token,
        autoGenerateWhenMissing: true,
        persistGeneratedToken: true,
    });
    if (tokenResolution.unavailableReason) {
        fail(`Gateway install blocked: ${tokenResolution.unavailableReason}`);
        return;
    }
    for (const warning of tokenResolution.warnings) {
        if (json) {
            warnings.push(warning);
        }
        else {
            runtime_js_1.defaultRuntime.log(warning);
        }
    }
    const { programArguments, workingDirectory, environment } = await (0, daemon_install_helpers_js_1.buildGatewayInstallPlan)({
        env: installEnv,
        port,
        runtime: runtimeRaw,
        existingEnvironment: existingServiceEnv,
        warn: (message) => {
            if (json) {
                warnings.push(message);
            }
            else {
                runtime_js_1.defaultRuntime.log(message);
            }
        },
        config: cfg,
    });
    await (0, response_js_1.installDaemonServiceAndEmit)({
        serviceNoun: "Gateway",
        service,
        warnings,
        emit,
        fail,
        install: async () => {
            await service.install({
                env: installEnv,
                stdout,
                programArguments,
                workingDirectory,
                environment,
            });
        },
    });
}
async function gatewayServiceNeedsAutoNodeExtraCaCertsRefresh(params) {
    try {
        const currentCommand = await params.service.readCommand(params.env);
        if (!currentCommand) {
            return false;
        }
        const currentExecPath = currentCommand.programArguments[0]?.trim();
        if (!currentExecPath) {
            return false;
        }
        const currentEnvironment = currentCommand.environment ?? {};
        const currentNodeExtraCaCerts = currentEnvironment.NODE_EXTRA_CA_CERTS?.trim();
        const expectedNodeExtraCaCerts = (0, node_startup_env_js_1.resolveNodeStartupTlsEnvironment)({
            env: {
                ...params.env,
                ...currentEnvironment,
                NODE_EXTRA_CA_CERTS: undefined,
            },
            execPath: currentExecPath,
            includeDarwinDefaults: false,
        }).NODE_EXTRA_CA_CERTS;
        if (!expectedNodeExtraCaCerts) {
            return false;
        }
        return currentNodeExtraCaCerts !== expectedNodeExtraCaCerts;
    }
    catch {
        return false;
    }
}
