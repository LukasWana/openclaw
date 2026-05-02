"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasHelpOrVersion = hasHelpOrVersion;
exports.hasFlag = hasFlag;
exports.hasRootVersionAlias = hasRootVersionAlias;
exports.isRootVersionInvocation = isRootVersionInvocation;
exports.isRootHelpInvocation = isRootHelpInvocation;
exports.getFlagValue = getFlagValue;
exports.getVerboseFlag = getVerboseFlag;
exports.getPositiveIntFlagValue = getPositiveIntFlagValue;
exports.getCommandPath = getCommandPath;
exports.getCommandPathWithRootOptions = getCommandPathWithRootOptions;
exports.getPrimaryCommand = getPrimaryCommand;
exports.getCommandPositionalsWithRootOptions = getCommandPositionalsWithRootOptions;
exports.buildParseArgv = buildParseArgv;
exports.shouldMigrateStateFromPath = shouldMigrateStateFromPath;
exports.shouldMigrateState = shouldMigrateState;
const runtime_binary_js_1 = require("../daemon/runtime-binary.js");
const cli_root_options_js_1 = require("../infra/cli-root-options.js");
const HELP_FLAGS = new Set(["-h", "--help"]);
const VERSION_FLAGS = new Set(["-V", "--version"]);
const ROOT_VERSION_ALIAS_FLAG = "-v";
function hasHelpOrVersion(argv) {
    return (argv.some((arg) => HELP_FLAGS.has(arg) || VERSION_FLAGS.has(arg)) || hasRootVersionAlias(argv));
}
function parsePositiveInt(value) {
    const parsed = Number.parseInt(value, 10);
    if (Number.isNaN(parsed) || parsed <= 0) {
        return undefined;
    }
    return parsed;
}
function hasFlag(argv, name) {
    const args = argv.slice(2);
    for (const arg of args) {
        if (arg === cli_root_options_js_1.FLAG_TERMINATOR) {
            break;
        }
        if (arg === name) {
            return true;
        }
    }
    return false;
}
function hasRootVersionAlias(argv) {
    const args = argv.slice(2);
    let hasAlias = false;
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (!arg) {
            continue;
        }
        if (arg === cli_root_options_js_1.FLAG_TERMINATOR) {
            break;
        }
        if (arg === ROOT_VERSION_ALIAS_FLAG) {
            hasAlias = true;
            continue;
        }
        const consumed = (0, cli_root_options_js_1.consumeRootOptionToken)(args, i);
        if (consumed > 0) {
            i += consumed - 1;
            continue;
        }
        if (arg.startsWith("-")) {
            continue;
        }
        return false;
    }
    return hasAlias;
}
function isRootVersionInvocation(argv) {
    return isRootInvocationForFlags(argv, VERSION_FLAGS, { includeVersionAlias: true });
}
function isRootInvocationForFlags(argv, targetFlags, options) {
    const args = argv.slice(2);
    let hasTarget = false;
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (!arg) {
            continue;
        }
        if (arg === cli_root_options_js_1.FLAG_TERMINATOR) {
            break;
        }
        if (targetFlags.has(arg) ||
            (options?.includeVersionAlias === true && arg === ROOT_VERSION_ALIAS_FLAG)) {
            hasTarget = true;
            continue;
        }
        const consumed = (0, cli_root_options_js_1.consumeRootOptionToken)(args, i);
        if (consumed > 0) {
            i += consumed - 1;
            continue;
        }
        // Unknown flags and subcommand-scoped help/version should fall back to Commander.
        return false;
    }
    return hasTarget;
}
function isRootHelpInvocation(argv) {
    return isRootInvocationForFlags(argv, HELP_FLAGS);
}
function getFlagValue(argv, name) {
    const args = argv.slice(2);
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (arg === cli_root_options_js_1.FLAG_TERMINATOR) {
            break;
        }
        if (arg === name) {
            const next = args[i + 1];
            return (0, cli_root_options_js_1.isValueToken)(next) ? next : null;
        }
        if (arg.startsWith(`${name}=`)) {
            const value = arg.slice(name.length + 1);
            return value ? value : null;
        }
    }
    return undefined;
}
function getVerboseFlag(argv, options) {
    if (hasFlag(argv, "--verbose")) {
        return true;
    }
    if (options?.includeDebug && hasFlag(argv, "--debug")) {
        return true;
    }
    return false;
}
function getPositiveIntFlagValue(argv, name) {
    const raw = getFlagValue(argv, name);
    if (raw === null || raw === undefined) {
        return raw;
    }
    return parsePositiveInt(raw);
}
function getCommandPath(argv, depth = 2) {
    return getCommandPathInternal(argv, depth, { skipRootOptions: false });
}
function getCommandPathWithRootOptions(argv, depth = 2) {
    return getCommandPathInternal(argv, depth, { skipRootOptions: true });
}
function getCommandPathInternal(argv, depth, opts) {
    const args = argv.slice(2);
    const path = [];
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (!arg) {
            continue;
        }
        if (arg === "--") {
            break;
        }
        if (opts.skipRootOptions) {
            const consumed = (0, cli_root_options_js_1.consumeRootOptionToken)(args, i);
            if (consumed > 0) {
                i += consumed - 1;
                continue;
            }
        }
        if (arg.startsWith("-")) {
            continue;
        }
        path.push(arg);
        if (path.length >= depth) {
            break;
        }
    }
    return path;
}
function getPrimaryCommand(argv) {
    const [primary] = getCommandPathWithRootOptions(argv, 1);
    return primary ?? null;
}
function consumeKnownOptionToken(args, index, booleanFlags, valueFlags) {
    const arg = args[index];
    if (!arg || arg === cli_root_options_js_1.FLAG_TERMINATOR || !arg.startsWith("-")) {
        return 0;
    }
    const equalsIndex = arg.indexOf("=");
    const flag = equalsIndex === -1 ? arg : arg.slice(0, equalsIndex);
    if (booleanFlags.has(flag)) {
        return equalsIndex === -1 ? 1 : 0;
    }
    if (!valueFlags.has(flag)) {
        return 0;
    }
    if (equalsIndex !== -1) {
        const value = arg.slice(equalsIndex + 1).trim();
        return value ? 1 : 0;
    }
    return (0, cli_root_options_js_1.isValueToken)(args[index + 1]) ? 2 : 0;
}
function getCommandPositionalsWithRootOptions(argv, options) {
    const args = argv.slice(2);
    const commandPath = options.commandPath;
    const booleanFlags = new Set(options.booleanFlags ?? []);
    const valueFlags = new Set(options.valueFlags ?? []);
    const positionals = [];
    let commandIndex = 0;
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (!arg || arg === cli_root_options_js_1.FLAG_TERMINATOR) {
            break;
        }
        const rootConsumed = (0, cli_root_options_js_1.consumeRootOptionToken)(args, i);
        if (rootConsumed > 0) {
            i += rootConsumed - 1;
            continue;
        }
        if (arg.startsWith("-")) {
            const optionConsumed = consumeKnownOptionToken(args, i, booleanFlags, valueFlags);
            if (optionConsumed === 0) {
                return null;
            }
            i += optionConsumed - 1;
            continue;
        }
        if (commandIndex < commandPath.length) {
            if (arg !== commandPath[commandIndex]) {
                return null;
            }
            commandIndex += 1;
            continue;
        }
        positionals.push(arg);
    }
    if (commandIndex < commandPath.length) {
        return null;
    }
    return positionals;
}
function buildParseArgv(params) {
    const baseArgv = params.rawArgs && params.rawArgs.length > 0
        ? params.rawArgs
        : params.fallbackArgv && params.fallbackArgv.length > 0
            ? params.fallbackArgv
            : process.argv;
    const programName = params.programName ?? "";
    const normalizedArgv = programName && baseArgv[0] === programName
        ? baseArgv.slice(1)
        : baseArgv[0]?.endsWith("openclaw")
            ? baseArgv.slice(1)
            : baseArgv;
    const looksLikeNode = normalizedArgv.length >= 2 &&
        ((0, runtime_binary_js_1.isNodeRuntime)(normalizedArgv[0] ?? "") || (0, runtime_binary_js_1.isBunRuntime)(normalizedArgv[0] ?? ""));
    if (looksLikeNode) {
        return normalizedArgv;
    }
    return ["node", programName || "openclaw", ...normalizedArgv];
}
function shouldMigrateStateFromPath(path) {
    if (path.length === 0) {
        return true;
    }
    const [primary, secondary] = path;
    if (primary === "health" || primary === "status" || primary === "sessions") {
        return false;
    }
    if (primary === "update" && secondary === "status") {
        return false;
    }
    if (primary === "config" && (secondary === "get" || secondary === "unset")) {
        return false;
    }
    if (primary === "models" && (secondary === "list" || secondary === "status")) {
        return false;
    }
    if (primary === "agent") {
        return false;
    }
    return true;
}
function shouldMigrateState(argv) {
    return shouldMigrateStateFromPath(getCommandPath(argv, 2));
}
