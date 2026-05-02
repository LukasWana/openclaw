"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseHealthRouteArgs = parseHealthRouteArgs;
exports.parseStatusRouteArgs = parseStatusRouteArgs;
exports.parseGatewayStatusRouteArgs = parseGatewayStatusRouteArgs;
exports.parseSessionsRouteArgs = parseSessionsRouteArgs;
exports.parseAgentsListRouteArgs = parseAgentsListRouteArgs;
exports.parseConfigGetRouteArgs = parseConfigGetRouteArgs;
exports.parseConfigUnsetRouteArgs = parseConfigUnsetRouteArgs;
exports.parseModelsListRouteArgs = parseModelsListRouteArgs;
exports.parseModelsStatusRouteArgs = parseModelsStatusRouteArgs;
const cli_root_options_js_1 = require("../../infra/cli-root-options.js");
const argv_js_1 = require("../argv.js");
function parseOptionalFlagValue(argv, name) {
    const value = (0, argv_js_1.getFlagValue)(argv, name);
    if (value === null) {
        return { ok: false };
    }
    return { ok: true, value };
}
function parseRepeatedFlagValues(argv, name) {
    const values = [];
    const args = argv.slice(2);
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (!arg || arg === "--") {
            break;
        }
        if (arg === name) {
            const next = args[i + 1];
            if (!(0, cli_root_options_js_1.isValueToken)(next)) {
                return null;
            }
            values.push(next);
            i += 1;
            continue;
        }
        if (arg.startsWith(`${name}=`)) {
            const value = arg.slice(name.length + 1).trim();
            if (!value) {
                return null;
            }
            values.push(value);
        }
    }
    return values;
}
function parseSinglePositional(argv, params) {
    const positionals = (0, argv_js_1.getCommandPositionalsWithRootOptions)(argv, params);
    if (!positionals || positionals.length !== 1) {
        return null;
    }
    return positionals[0] ?? null;
}
function parseHealthRouteArgs(argv) {
    const timeoutMs = (0, argv_js_1.getPositiveIntFlagValue)(argv, "--timeout");
    if (timeoutMs === null) {
        return null;
    }
    return {
        json: (0, argv_js_1.hasFlag)(argv, "--json"),
        verbose: (0, argv_js_1.getVerboseFlag)(argv, { includeDebug: true }),
        timeoutMs,
    };
}
function parseStatusRouteArgs(argv) {
    const timeoutMs = (0, argv_js_1.getPositiveIntFlagValue)(argv, "--timeout");
    if (timeoutMs === null) {
        return null;
    }
    return {
        json: (0, argv_js_1.hasFlag)(argv, "--json"),
        deep: (0, argv_js_1.hasFlag)(argv, "--deep"),
        all: (0, argv_js_1.hasFlag)(argv, "--all"),
        usage: (0, argv_js_1.hasFlag)(argv, "--usage"),
        verbose: (0, argv_js_1.getVerboseFlag)(argv, { includeDebug: true }),
        timeoutMs,
    };
}
function parseGatewayStatusRouteArgs(argv) {
    const url = parseOptionalFlagValue(argv, "--url");
    if (!url.ok) {
        return null;
    }
    const token = parseOptionalFlagValue(argv, "--token");
    if (!token.ok) {
        return null;
    }
    const password = parseOptionalFlagValue(argv, "--password");
    if (!password.ok) {
        return null;
    }
    const timeout = parseOptionalFlagValue(argv, "--timeout");
    if (!timeout.ok) {
        return null;
    }
    const ssh = parseOptionalFlagValue(argv, "--ssh");
    if (!ssh.ok || ssh.value !== undefined) {
        return null;
    }
    const sshIdentity = parseOptionalFlagValue(argv, "--ssh-identity");
    if (!sshIdentity.ok || sshIdentity.value !== undefined) {
        return null;
    }
    if ((0, argv_js_1.hasFlag)(argv, "--ssh-auto")) {
        return null;
    }
    return {
        rpc: {
            url: url.value,
            token: token.value,
            password: password.value,
            timeout: timeout.value,
        },
        deep: (0, argv_js_1.hasFlag)(argv, "--deep"),
        json: (0, argv_js_1.hasFlag)(argv, "--json"),
        requireRpc: (0, argv_js_1.hasFlag)(argv, "--require-rpc"),
        probe: !(0, argv_js_1.hasFlag)(argv, "--no-probe"),
    };
}
function parseSessionsRouteArgs(argv) {
    const agent = parseOptionalFlagValue(argv, "--agent");
    if (!agent.ok) {
        return null;
    }
    const store = parseOptionalFlagValue(argv, "--store");
    if (!store.ok) {
        return null;
    }
    const active = parseOptionalFlagValue(argv, "--active");
    if (!active.ok) {
        return null;
    }
    return {
        json: (0, argv_js_1.hasFlag)(argv, "--json"),
        allAgents: (0, argv_js_1.hasFlag)(argv, "--all-agents"),
        agent: agent.value,
        store: store.value,
        active: active.value,
    };
}
function parseAgentsListRouteArgs(argv) {
    return {
        json: (0, argv_js_1.hasFlag)(argv, "--json"),
        bindings: (0, argv_js_1.hasFlag)(argv, "--bindings"),
    };
}
function parseConfigGetRouteArgs(argv) {
    const path = parseSinglePositional(argv, {
        commandPath: ["config", "get"],
        booleanFlags: ["--json"],
    });
    if (!path) {
        return null;
    }
    return {
        path,
        json: (0, argv_js_1.hasFlag)(argv, "--json"),
    };
}
function parseConfigUnsetRouteArgs(argv) {
    const path = parseSinglePositional(argv, {
        commandPath: ["config", "unset"],
    });
    if (!path) {
        return null;
    }
    return { path };
}
function parseModelsListRouteArgs(argv) {
    const provider = parseOptionalFlagValue(argv, "--provider");
    if (!provider.ok) {
        return null;
    }
    return {
        provider: provider.value,
        all: (0, argv_js_1.hasFlag)(argv, "--all"),
        local: (0, argv_js_1.hasFlag)(argv, "--local"),
        json: (0, argv_js_1.hasFlag)(argv, "--json"),
        plain: (0, argv_js_1.hasFlag)(argv, "--plain"),
    };
}
function parseModelsStatusRouteArgs(argv) {
    const probeProvider = parseOptionalFlagValue(argv, "--probe-provider");
    if (!probeProvider.ok) {
        return null;
    }
    const probeTimeout = parseOptionalFlagValue(argv, "--probe-timeout");
    if (!probeTimeout.ok) {
        return null;
    }
    const probeConcurrency = parseOptionalFlagValue(argv, "--probe-concurrency");
    if (!probeConcurrency.ok) {
        return null;
    }
    const probeMaxTokens = parseOptionalFlagValue(argv, "--probe-max-tokens");
    if (!probeMaxTokens.ok) {
        return null;
    }
    const agent = parseOptionalFlagValue(argv, "--agent");
    if (!agent.ok) {
        return null;
    }
    const probeProfileValues = parseRepeatedFlagValues(argv, "--probe-profile");
    if (probeProfileValues === null) {
        return null;
    }
    const probeProfile = probeProfileValues.length === 0
        ? undefined
        : probeProfileValues.length === 1
            ? probeProfileValues[0]
            : probeProfileValues;
    return {
        probeProvider: probeProvider.value,
        probeTimeout: probeTimeout.value,
        probeConcurrency: probeConcurrency.value,
        probeMaxTokens: probeMaxTokens.value,
        agent: agent.value,
        probeProfile,
        json: (0, argv_js_1.hasFlag)(argv, "--json"),
        plain: (0, argv_js_1.hasFlag)(argv, "--plain"),
        check: (0, argv_js_1.hasFlag)(argv, "--check"),
        probe: (0, argv_js_1.hasFlag)(argv, "--probe"),
    };
}
