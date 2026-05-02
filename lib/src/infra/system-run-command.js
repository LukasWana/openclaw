"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatExecCommand = formatExecCommand;
exports.extractShellCommandFromArgv = extractShellCommandFromArgv;
exports.validateSystemRunCommandConsistency = validateSystemRunCommandConsistency;
exports.resolveSystemRunCommand = resolveSystemRunCommand;
exports.resolveSystemRunCommandRequest = resolveSystemRunCommandRequest;
const exec_wrapper_resolution_js_1 = require("./exec-wrapper-resolution.js");
const shell_inline_command_js_1 = require("./shell-inline-command.js");
function formatExecCommand(argv) {
    return argv
        .map((arg) => {
        if (arg.length === 0) {
            return '""';
        }
        const needsQuotes = /\s|"/.test(arg);
        if (!needsQuotes) {
            return arg;
        }
        return `"${arg.replace(/"/g, '\\"')}"`;
    })
        .join(" ");
}
function extractShellCommandFromArgv(argv) {
    return (0, exec_wrapper_resolution_js_1.extractShellWrapperCommand)(argv).command;
}
const POSIX_OR_POWERSHELL_INLINE_WRAPPER_NAMES = new Set([
    "ash",
    "bash",
    "dash",
    "fish",
    "ksh",
    "powershell",
    "pwsh",
    "sh",
    "zsh",
]);
function unwrapShellWrapperArgv(argv) {
    const dispatchUnwrapped = (0, exec_wrapper_resolution_js_1.unwrapDispatchWrappersForResolution)(argv);
    const shellMultiplexer = (0, exec_wrapper_resolution_js_1.unwrapKnownShellMultiplexerInvocation)(dispatchUnwrapped);
    return shellMultiplexer.kind === "unwrapped" ? shellMultiplexer.argv : dispatchUnwrapped;
}
function hasTrailingPositionalArgvAfterInlineCommand(argv) {
    const wrapperArgv = unwrapShellWrapperArgv(argv);
    const token0 = wrapperArgv[0]?.trim();
    if (!token0) {
        return false;
    }
    const wrapper = (0, exec_wrapper_resolution_js_1.normalizeExecutableToken)(token0);
    if (!POSIX_OR_POWERSHELL_INLINE_WRAPPER_NAMES.has(wrapper)) {
        return false;
    }
    const inlineCommandIndex = wrapper === "powershell" || wrapper === "pwsh"
        ? (0, shell_inline_command_js_1.resolveInlineCommandMatch)(wrapperArgv, shell_inline_command_js_1.POWERSHELL_INLINE_COMMAND_FLAGS).valueTokenIndex
        : (0, shell_inline_command_js_1.resolveInlineCommandMatch)(wrapperArgv, shell_inline_command_js_1.POSIX_INLINE_COMMAND_FLAGS, {
            allowCombinedC: true,
        }).valueTokenIndex;
    if (inlineCommandIndex === null) {
        return false;
    }
    return wrapperArgv.slice(inlineCommandIndex + 1).some((entry) => entry.trim().length > 0);
}
function buildSystemRunCommandDisplay(argv) {
    const shellWrapperResolution = (0, exec_wrapper_resolution_js_1.extractShellWrapperCommand)(argv);
    const shellPayload = shellWrapperResolution.command;
    const shellWrapperPositionalArgv = hasTrailingPositionalArgvAfterInlineCommand(argv);
    const envManipulationBeforeShellWrapper = shellWrapperResolution.isWrapper && (0, exec_wrapper_resolution_js_1.hasEnvManipulationBeforeShellWrapper)(argv);
    const formattedArgv = formatExecCommand(argv);
    const previewText = shellPayload !== null && !envManipulationBeforeShellWrapper && !shellWrapperPositionalArgv
        ? shellPayload.trim()
        : null;
    return {
        shellPayload,
        commandText: formattedArgv,
        previewText,
    };
}
function normalizeRawCommandText(rawCommand) {
    return typeof rawCommand === "string" && rawCommand.trim().length > 0 ? rawCommand.trim() : null;
}
function validateSystemRunCommandConsistency(params) {
    const raw = normalizeRawCommandText(params.rawCommand);
    const display = buildSystemRunCommandDisplay(params.argv);
    if (raw) {
        const matchesCanonicalArgv = raw === display.commandText;
        const matchesLegacyShellText = params.allowLegacyShellText === true &&
            display.previewText !== null &&
            raw === display.previewText;
        if (!matchesCanonicalArgv && !matchesLegacyShellText) {
            return {
                ok: false,
                message: "INVALID_REQUEST: rawCommand does not match command",
                details: {
                    code: "RAW_COMMAND_MISMATCH",
                    rawCommand: raw,
                    inferred: display.commandText,
                    formattedArgv: display.commandText,
                },
            };
        }
    }
    return {
        ok: true,
        shellPayload: display.shellPayload,
        commandText: display.commandText,
        previewText: display.previewText,
    };
}
function resolveSystemRunCommand(params) {
    return resolveSystemRunCommandWithMode(params, false);
}
function resolveSystemRunCommandRequest(params) {
    return resolveSystemRunCommandWithMode(params, true);
}
function resolveSystemRunCommandWithMode(params, allowLegacyShellText) {
    const raw = normalizeRawCommandText(params.rawCommand);
    const command = Array.isArray(params.command) ? params.command : [];
    if (command.length === 0) {
        if (raw) {
            return {
                ok: false,
                message: "rawCommand requires params.command",
                details: { code: "MISSING_COMMAND" },
            };
        }
        return {
            ok: true,
            argv: [],
            commandText: "",
            shellPayload: null,
            previewText: null,
        };
    }
    const argv = command.map((v) => String(v));
    const validation = validateSystemRunCommandConsistency({
        argv,
        rawCommand: raw,
        allowLegacyShellText,
    });
    if (!validation.ok) {
        return {
            ok: false,
            message: validation.message,
            details: validation.details ?? { code: "RAW_COMMAND_MISMATCH" },
        };
    }
    return {
        ok: true,
        argv,
        commandText: validation.commandText,
        shellPayload: validation.shellPayload,
        previewText: validation.previewText,
    };
}
