"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dockerSandboxBackendManager = void 0;
exports.createDockerSandboxBackend = createDockerSandboxBackend;
exports.createDockerSandboxBackendHandle = createDockerSandboxBackendHandle;
exports.runDockerSandboxShellCommand = runDockerSandboxShellCommand;
const bash_tools_shared_js_1 = require("../bash-tools.shared.js");
const config_js_1 = require("./config.js");
const docker_js_1 = require("./docker.js");
function resolveConfiguredDockerRuntimeImage(params) {
    const sandboxCfg = (0, config_js_1.resolveSandboxConfigForAgent)(params.config, params.agentId);
    switch (params.configLabelKind) {
        case "BrowserImage":
            return sandboxCfg.browser.image;
        case "Image":
        case undefined:
        default:
            return sandboxCfg.docker.image;
    }
}
async function createDockerSandboxBackend(params) {
    const containerName = await (0, docker_js_1.ensureSandboxContainer)({
        sessionKey: params.sessionKey,
        workspaceDir: params.workspaceDir,
        agentWorkspaceDir: params.agentWorkspaceDir,
        cfg: params.cfg,
    });
    return createDockerSandboxBackendHandle({
        containerName,
        workdir: params.cfg.docker.workdir,
        env: params.cfg.docker.env,
        image: params.cfg.docker.image,
    });
}
function createDockerSandboxBackendHandle(params) {
    return {
        id: "docker",
        runtimeId: params.containerName,
        runtimeLabel: params.containerName,
        workdir: params.workdir,
        env: params.env,
        configLabel: params.image,
        configLabelKind: "Image",
        capabilities: {
            browser: true,
        },
        async buildExecSpec({ command, workdir, env, usePty }) {
            return {
                argv: [
                    "docker",
                    ...(0, bash_tools_shared_js_1.buildDockerExecArgs)({
                        containerName: params.containerName,
                        command,
                        workdir: workdir ?? params.workdir,
                        env,
                        tty: usePty,
                    }),
                ],
                env: process.env,
                stdinMode: usePty ? "pipe-open" : "pipe-closed",
            };
        },
        runShellCommand(command) {
            return runDockerSandboxShellCommand({
                containerName: params.containerName,
                ...command,
            });
        },
    };
}
function runDockerSandboxShellCommand(params) {
    const dockerArgs = [
        "exec",
        "-i",
        params.containerName,
        "sh",
        "-c",
        params.script,
        "openclaw-sandbox-fs",
    ];
    if (params.args?.length) {
        dockerArgs.push(...params.args);
    }
    return (0, docker_js_1.execDockerRaw)(dockerArgs, {
        input: params.stdin,
        allowFailure: params.allowFailure,
        signal: params.signal,
    });
}
exports.dockerSandboxBackendManager = {
    async describeRuntime({ entry, config, agentId }) {
        const state = await (0, docker_js_1.dockerContainerState)(entry.containerName);
        let actualConfigLabel = entry.image;
        if (state.exists) {
            try {
                const result = await (0, docker_js_1.execDocker)(["inspect", "-f", "{{.Config.Image}}", entry.containerName], { allowFailure: true });
                if (result.code === 0) {
                    actualConfigLabel = result.stdout.trim() || actualConfigLabel;
                }
            }
            catch {
                // ignore inspect failures
            }
        }
        const configuredImage = resolveConfiguredDockerRuntimeImage({
            config,
            agentId,
            configLabelKind: entry.configLabelKind,
        });
        return {
            running: state.running,
            actualConfigLabel,
            configLabelMatch: actualConfigLabel === configuredImage,
        };
    },
    async removeRuntime({ entry }) {
        try {
            await (0, docker_js_1.execDocker)(["rm", "-f", entry.containerName], { allowFailure: true });
        }
        catch {
            // ignore removal failures
        }
    },
};
