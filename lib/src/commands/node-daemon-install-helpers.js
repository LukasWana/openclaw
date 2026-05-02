"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildNodeInstallPlan = buildNodeInstallPlan;
const constants_js_1 = require("../daemon/constants.js");
const program_args_js_1 = require("../daemon/program-args.js");
const service_env_js_1 = require("../daemon/service-env.js");
const daemon_install_plan_shared_js_1 = require("./daemon-install-plan.shared.js");
async function buildNodeInstallPlan(params) {
    const { devMode, nodePath } = await (0, daemon_install_plan_shared_js_1.resolveDaemonInstallRuntimeInputs)({
        env: params.env,
        runtime: params.runtime,
        devMode: params.devMode,
        nodePath: params.nodePath,
    });
    const { programArguments, workingDirectory } = await (0, program_args_js_1.resolveNodeProgramArguments)({
        host: params.host,
        port: params.port,
        tls: params.tls,
        tlsFingerprint: params.tlsFingerprint,
        nodeId: params.nodeId,
        displayName: params.displayName,
        dev: devMode,
        runtime: params.runtime,
        nodePath,
    });
    await (0, daemon_install_plan_shared_js_1.emitDaemonInstallRuntimeWarning)({
        env: params.env,
        runtime: params.runtime,
        programArguments,
        warn: params.warn,
        title: "Node daemon runtime",
    });
    const environment = (0, service_env_js_1.buildNodeServiceEnvironment)({
        env: params.env,
        // Match the gateway install path so supervised node services keep the chosen
        // node toolchain on PATH for sibling binaries like npm/pnpm when needed.
        extraPathDirs: (0, daemon_install_plan_shared_js_1.resolveDaemonNodeBinDir)(nodePath),
    });
    const description = (0, constants_js_1.formatNodeServiceDescription)({
        version: environment.OPENCLAW_SERVICE_VERSION,
    });
    return { programArguments, workingDirectory, environment, description };
}
