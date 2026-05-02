"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseCliContainerArgs = parseCliContainerArgs;
exports.resolveCliContainerTarget = resolveCliContainerTarget;
exports.maybeRunCliInContainer = maybeRunCliInContainer;
const node_child_process_1 = require("node:child_process");
const cli_root_options_js_1 = require("../infra/cli-root-options.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const argv_invocation_js_1 = require("./argv-invocation.js");
const root_option_forward_js_1 = require("./root-option-forward.js");
const root_option_value_js_1 = require("./root-option-value.js");
function parseCliContainerArgs(argv) {
    if (argv.length < 2) {
        return { ok: true, container: null, argv };
    }
    const out = argv.slice(0, 2);
    let container = null;
    const args = argv.slice(2);
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (arg === undefined) {
            continue;
        }
        if (arg === cli_root_options_js_1.FLAG_TERMINATOR) {
            out.push(arg, ...args.slice(i + 1));
            break;
        }
        if (arg === "--container" || arg.startsWith("--container=")) {
            const next = args[i + 1];
            const { value, consumedNext } = (0, root_option_value_js_1.takeCliRootOptionValue)(arg, next);
            if (consumedNext) {
                i += 1;
            }
            if (!value) {
                return { ok: false, error: "--container requires a value" };
            }
            container = value;
            continue;
        }
        const consumedRootOption = (0, root_option_forward_js_1.forwardConsumedCliRootOption)(args, i, out);
        if (consumedRootOption > 0) {
            i += consumedRootOption - 1;
            continue;
        }
        out.push(arg);
    }
    return { ok: true, container, argv: out };
}
function resolveCliContainerTarget(argv, env = process.env) {
    const parsed = parseCliContainerArgs(argv);
    if (!parsed.ok) {
        throw new Error(parsed.error);
    }
    return parsed.container ?? (0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_CONTAINER) ?? null;
}
function isContainerRunning(params) {
    const result = params.deps.spawnSync(params.exec.command, [...params.exec.argsPrefix, "inspect", "--format", "{{.State.Running}}", params.containerName], params.exec.command === "sudo"
        ? { encoding: "utf8", stdio: ["inherit", "pipe", "inherit"] }
        : { encoding: "utf8" });
    return result.status === 0 && result.stdout.trim() === "true";
}
function candidateContainerRuntimes() {
    return [
        {
            runtime: "podman",
            command: "podman",
            argsPrefix: [],
        },
        {
            runtime: "docker",
            command: "docker",
            argsPrefix: [],
        },
    ];
}
function resolveRunningContainer(params) {
    const matches = [];
    const candidates = candidateContainerRuntimes();
    for (const exec of candidates) {
        if (isContainerRunning({
            exec,
            containerName: params.containerName,
            deps: params.deps,
        })) {
            matches.push({ ...exec, containerName: params.containerName });
            if (exec.runtime === "docker") {
                break;
            }
        }
    }
    if (matches.length === 0) {
        return null;
    }
    if (matches.length > 1) {
        const runtimes = matches.map((match) => match.runtime).join(", ");
        throw new Error(`Container "${params.containerName}" is running under multiple runtimes (${runtimes}); use a unique container name.`);
    }
    return matches[0];
}
function buildContainerExecArgs(params) {
    const envFlag = params.exec.runtime === "docker" ? "-e" : "--env";
    const interactiveFlags = ["-i", ...(params.stdinIsTTY && params.stdoutIsTTY ? ["-t"] : [])];
    return [
        ...params.exec.argsPrefix,
        "exec",
        ...interactiveFlags,
        envFlag,
        `OPENCLAW_CONTAINER_HINT=${params.containerName}`,
        envFlag,
        "OPENCLAW_CLI_CONTAINER_BYPASS=1",
        params.containerName,
        "openclaw",
        ...params.argv,
    ];
}
function buildContainerExecEnv(env) {
    const next = { ...env };
    // Container-targeted CLI invocations should use the container's own profile
    // and gateway auth/runtime state rather than inheriting host overrides.
    delete next.OPENCLAW_PROFILE;
    delete next.OPENCLAW_GATEWAY_PORT;
    delete next.OPENCLAW_GATEWAY_URL;
    delete next.OPENCLAW_GATEWAY_TOKEN;
    delete next.OPENCLAW_GATEWAY_PASSWORD;
    // The child CLI should render container-aware follow-up commands via
    // OPENCLAW_CONTAINER_HINT, but it should not treat itself as still
    // container-targeted for validation/routing.
    next.OPENCLAW_CONTAINER = "";
    return next;
}
function isBlockedContainerCommand(argv) {
    if ((0, argv_invocation_js_1.resolveCliArgvInvocation)(["node", "openclaw", ...argv]).primary === "update") {
        return true;
    }
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (!arg || arg === cli_root_options_js_1.FLAG_TERMINATOR) {
            return false;
        }
        if (arg === "--update") {
            return true;
        }
        const consumedRootOption = (0, cli_root_options_js_1.consumeRootOptionToken)(argv, i);
        if (consumedRootOption > 0) {
            i += consumedRootOption - 1;
            continue;
        }
        if (!arg.startsWith("-")) {
            return false;
        }
    }
    return false;
}
function maybeRunCliInContainer(argv, deps) {
    const resolvedDeps = {
        env: deps?.env ?? process.env,
        spawnSync: deps?.spawnSync ?? node_child_process_1.spawnSync,
        stdinIsTTY: deps?.stdinIsTTY ?? process.stdin.isTTY,
        stdoutIsTTY: deps?.stdoutIsTTY ?? process.stdout.isTTY,
    };
    if (resolvedDeps.env.OPENCLAW_CLI_CONTAINER_BYPASS === "1") {
        return { handled: false, argv };
    }
    const parsed = parseCliContainerArgs(argv);
    if (!parsed.ok) {
        throw new Error(parsed.error);
    }
    const containerName = resolveCliContainerTarget(argv, resolvedDeps.env);
    if (!containerName) {
        return { handled: false, argv: parsed.argv };
    }
    if (isBlockedContainerCommand(parsed.argv.slice(2))) {
        throw new Error("openclaw update is not supported with --container; rebuild or restart the container image instead.");
    }
    const runningContainer = resolveRunningContainer({
        containerName,
        env: resolvedDeps.env,
        deps: resolvedDeps,
    });
    if (!runningContainer) {
        throw new Error(`No running container matched "${containerName}" under podman or docker.`);
    }
    const result = resolvedDeps.spawnSync(runningContainer.command, buildContainerExecArgs({
        exec: runningContainer,
        containerName: runningContainer.containerName,
        argv: parsed.argv.slice(2),
        stdinIsTTY: resolvedDeps.stdinIsTTY,
        stdoutIsTTY: resolvedDeps.stdoutIsTTY,
    }), {
        stdio: "inherit",
        env: buildContainerExecEnv(resolvedDeps.env),
    });
    return {
        handled: true,
        exitCode: typeof result.status === "number" ? result.status : 1,
    };
}
