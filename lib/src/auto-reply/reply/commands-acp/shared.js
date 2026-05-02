"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SESSION_ID_RE = exports.ACP_STEER_OUTPUT_LIMIT = exports.ACP_SESSIONS_USAGE = exports.ACP_DOCTOR_USAGE = exports.ACP_INSTALL_USAGE = exports.ACP_STATUS_USAGE = exports.ACP_RESET_OPTIONS_USAGE = exports.ACP_MODEL_USAGE = exports.ACP_TIMEOUT_USAGE = exports.ACP_PERMISSIONS_USAGE = exports.ACP_CWD_USAGE = exports.ACP_SET_USAGE = exports.ACP_SET_MODE_USAGE = exports.ACP_STEER_USAGE = exports.ACP_SPAWN_USAGE = exports.COMMAND = void 0;
exports.stopWithText = stopWithText;
exports.resolveAcpAction = resolveAcpAction;
exports.parseSpawnInput = parseSpawnInput;
exports.parseSteerInput = parseSteerInput;
exports.parseSingleValueCommandInput = parseSingleValueCommandInput;
exports.parseSetCommandInput = parseSetCommandInput;
exports.parseOptionalSingleTarget = parseOptionalSingleTarget;
exports.resolveAcpHelpText = resolveAcpHelpText;
exports.formatRuntimeOptionsText = formatRuntimeOptionsText;
exports.formatAcpCapabilitiesText = formatAcpCapabilitiesText;
exports.resolveCommandRequestId = resolveCommandRequestId;
exports.collectAcpErrorText = collectAcpErrorText;
exports.withAcpCommandErrorBoundary = withAcpCommandErrorBoundary;
const node_crypto_1 = require("node:crypto");
const error_text_js_1 = require("../../../acp/runtime/error-text.js");
const thread_bindings_policy_js_1 = require("../../../channels/thread-bindings-policy.js");
const session_key_js_1 = require("../../../routing/session-key.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const context_js_1 = require("./context.js");
exports.COMMAND = "/acp";
exports.ACP_SPAWN_USAGE = "Usage: /acp spawn [harness-id] [--mode persistent|oneshot] [--thread auto|here|off] [--bind here|off] [--cwd <path>] [--label <label>].";
exports.ACP_STEER_USAGE = "Usage: /acp steer [--session <session-key|session-id|session-label>] <instruction>";
exports.ACP_SET_MODE_USAGE = "Usage: /acp set-mode <mode> [session-key|session-id|session-label]";
exports.ACP_SET_USAGE = "Usage: /acp set <key> <value> [session-key|session-id|session-label]";
exports.ACP_CWD_USAGE = "Usage: /acp cwd <path> [session-key|session-id|session-label]";
exports.ACP_PERMISSIONS_USAGE = "Usage: /acp permissions <profile> [session-key|session-id|session-label]";
exports.ACP_TIMEOUT_USAGE = "Usage: /acp timeout <seconds> [session-key|session-id|session-label]";
exports.ACP_MODEL_USAGE = "Usage: /acp model <model-id> [session-key|session-id|session-label]";
exports.ACP_RESET_OPTIONS_USAGE = "Usage: /acp reset-options [session-key|session-id|session-label]";
exports.ACP_STATUS_USAGE = "Usage: /acp status [session-key|session-id|session-label]";
exports.ACP_INSTALL_USAGE = "Usage: /acp install";
exports.ACP_DOCTOR_USAGE = "Usage: /acp doctor";
exports.ACP_SESSIONS_USAGE = "Usage: /acp sessions";
exports.ACP_STEER_OUTPUT_LIMIT = 800;
var session_id_js_1 = require("../../../sessions/session-id.js");
Object.defineProperty(exports, "SESSION_ID_RE", { enumerable: true, get: function () { return session_id_js_1.SESSION_ID_RE; } });
const ACP_UNICODE_DASH_PREFIX_RE = /^[\u2010\u2011\u2012\u2013\u2014\u2015\u2212\uFE58\uFE63\uFF0D]+/;
function stopWithText(text) {
    return {
        shouldContinue: false,
        reply: { text },
    };
}
function resolveAcpAction(tokens) {
    const action = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(tokens[0]);
    if (action === "spawn" ||
        action === "cancel" ||
        action === "steer" ||
        action === "close" ||
        action === "sessions" ||
        action === "status" ||
        action === "set-mode" ||
        action === "set" ||
        action === "cwd" ||
        action === "permissions" ||
        action === "timeout" ||
        action === "model" ||
        action === "reset-options" ||
        action === "doctor" ||
        action === "install" ||
        action === "help") {
        tokens.shift();
        return action;
    }
    return "help";
}
function readOptionValue(params) {
    const token = normalizeAcpOptionToken(params.tokens[params.index] ?? "");
    if (token === params.flag) {
        const nextValue = normalizeAcpOptionToken(params.tokens[params.index + 1] ?? "");
        if (!nextValue || nextValue.startsWith("--")) {
            return {
                matched: true,
                nextIndex: params.index + 1,
                error: `${params.flag} requires a value`,
            };
        }
        return {
            matched: true,
            value: nextValue,
            nextIndex: params.index + 2,
        };
    }
    if (token.startsWith(`${params.flag}=`)) {
        const value = token.slice(`${params.flag}=`.length).trim();
        if (!value) {
            return {
                matched: true,
                nextIndex: params.index + 1,
                error: `${params.flag} requires a value`,
            };
        }
        return {
            matched: true,
            value,
            nextIndex: params.index + 1,
        };
    }
    return { matched: false };
}
function normalizeAcpOptionToken(raw) {
    const token = raw.trim();
    if (!token || token.startsWith("--")) {
        return token;
    }
    const dashPrefix = token.match(ACP_UNICODE_DASH_PREFIX_RE)?.[0];
    if (!dashPrefix) {
        return token;
    }
    return `--${token.slice(dashPrefix.length)}`;
}
function resolveDefaultSpawnThreadMode(params) {
    const channel = (0, context_js_1.resolveAcpCommandChannel)(params);
    if (!(0, thread_bindings_policy_js_1.supportsAutomaticThreadBindingSpawn)(channel)) {
        return "off";
    }
    const currentThreadId = (0, context_js_1.resolveAcpCommandThreadId)(params);
    return currentThreadId ? "here" : "auto";
}
function parseSpawnInput(params, tokens) {
    const normalizedTokens = tokens.map((token) => normalizeAcpOptionToken(token));
    let mode = "persistent";
    let thread = resolveDefaultSpawnThreadMode(params);
    let sawThreadOption = false;
    let bind = "off";
    let cwd;
    let label;
    let rawAgentId;
    for (let i = 0; i < normalizedTokens.length;) {
        const token = normalizedTokens[i] ?? "";
        const modeOption = readOptionValue({ tokens: normalizedTokens, index: i, flag: "--mode" });
        if (modeOption.matched) {
            if (modeOption.error) {
                return { ok: false, error: `${modeOption.error}. ${exports.ACP_SPAWN_USAGE}` };
            }
            const raw = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(modeOption.value);
            if (raw !== "persistent" && raw !== "oneshot") {
                return {
                    ok: false,
                    error: `Invalid --mode value "${modeOption.value}". Use persistent or oneshot.`,
                };
            }
            mode = raw;
            i = modeOption.nextIndex;
            continue;
        }
        const bindOption = readOptionValue({ tokens: normalizedTokens, index: i, flag: "--bind" });
        if (bindOption.matched) {
            if (bindOption.error) {
                return { ok: false, error: `${bindOption.error}. ${exports.ACP_SPAWN_USAGE}` };
            }
            const raw = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(bindOption.value);
            if (raw !== "here" && raw !== "off") {
                return {
                    ok: false,
                    error: `Invalid --bind value "${bindOption.value}". Use here or off.`,
                };
            }
            bind = raw;
            i = bindOption.nextIndex;
            continue;
        }
        const threadOption = readOptionValue({
            tokens: normalizedTokens,
            index: i,
            flag: "--thread",
        });
        if (threadOption.matched) {
            if (threadOption.error) {
                return { ok: false, error: `${threadOption.error}. ${exports.ACP_SPAWN_USAGE}` };
            }
            const raw = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(threadOption.value);
            if (raw !== "auto" && raw !== "here" && raw !== "off") {
                return {
                    ok: false,
                    error: `Invalid --thread value "${threadOption.value}". Use auto, here, or off.`,
                };
            }
            thread = raw;
            sawThreadOption = true;
            i = threadOption.nextIndex;
            continue;
        }
        const cwdOption = readOptionValue({ tokens: normalizedTokens, index: i, flag: "--cwd" });
        if (cwdOption.matched) {
            if (cwdOption.error) {
                return { ok: false, error: `${cwdOption.error}. ${exports.ACP_SPAWN_USAGE}` };
            }
            cwd = (0, string_coerce_js_1.normalizeOptionalString)(cwdOption.value);
            i = cwdOption.nextIndex;
            continue;
        }
        const labelOption = readOptionValue({ tokens: normalizedTokens, index: i, flag: "--label" });
        if (labelOption.matched) {
            if (labelOption.error) {
                return { ok: false, error: `${labelOption.error}. ${exports.ACP_SPAWN_USAGE}` };
            }
            label = (0, string_coerce_js_1.normalizeOptionalString)(labelOption.value);
            i = labelOption.nextIndex;
            continue;
        }
        if (token.startsWith("--")) {
            return {
                ok: false,
                error: `Unknown option: ${token}. ${exports.ACP_SPAWN_USAGE}`,
            };
        }
        if (!rawAgentId) {
            rawAgentId = (0, string_coerce_js_1.normalizeOptionalString)(token);
            i += 1;
            continue;
        }
        return {
            ok: false,
            error: `Unexpected argument: ${token}. ${exports.ACP_SPAWN_USAGE}`,
        };
    }
    const fallbackAgent = (0, string_coerce_js_1.normalizeOptionalString)(params.cfg.acp?.defaultAgent) ?? "";
    const selectedAgent = (0, string_coerce_js_1.normalizeOptionalString)(rawAgentId) ?? fallbackAgent;
    if (!selectedAgent) {
        return {
            ok: false,
            error: `ACP target harness id is required. Pass an ACP harness id (for example codex) or configure acp.defaultAgent. ${exports.ACP_SPAWN_USAGE}`,
        };
    }
    const normalizedAgentId = (0, session_key_js_1.normalizeAgentId)(selectedAgent);
    if (bind !== "off" && !sawThreadOption) {
        thread = "off";
    }
    if (thread !== "off" && bind !== "off") {
        return {
            ok: false,
            error: `Use either --thread or --bind for /acp spawn, not both. ${exports.ACP_SPAWN_USAGE}`,
        };
    }
    return {
        ok: true,
        value: {
            agentId: normalizedAgentId,
            mode,
            thread,
            bind,
            cwd,
            label,
        },
    };
}
function parseSteerInput(tokens) {
    const normalizedTokens = tokens.map((token) => normalizeAcpOptionToken(token));
    let sessionToken;
    const instructionTokens = [];
    for (let i = 0; i < normalizedTokens.length;) {
        const sessionOption = readOptionValue({
            tokens: normalizedTokens,
            index: i,
            flag: "--session",
        });
        if (sessionOption.matched) {
            if (sessionOption.error) {
                return {
                    ok: false,
                    error: `${sessionOption.error}. ${exports.ACP_STEER_USAGE}`,
                };
            }
            sessionToken = (0, string_coerce_js_1.normalizeOptionalString)(sessionOption.value);
            i = sessionOption.nextIndex;
            continue;
        }
        instructionTokens.push(tokens[i] ?? "");
        i += 1;
    }
    const instruction = instructionTokens.join(" ").trim();
    if (!instruction) {
        return {
            ok: false,
            error: exports.ACP_STEER_USAGE,
        };
    }
    return {
        ok: true,
        value: {
            sessionToken,
            instruction,
        },
    };
}
function parseSingleValueCommandInput(tokens, usage) {
    const value = (0, string_coerce_js_1.normalizeOptionalString)(tokens[0]) ?? "";
    if (!value) {
        return { ok: false, error: usage };
    }
    if (tokens.length > 2) {
        return { ok: false, error: usage };
    }
    const sessionToken = (0, string_coerce_js_1.normalizeOptionalString)(tokens[1]);
    return {
        ok: true,
        value: {
            value,
            sessionToken,
        },
    };
}
function parseSetCommandInput(tokens) {
    const key = (0, string_coerce_js_1.normalizeOptionalString)(tokens[0]) ?? "";
    const value = (0, string_coerce_js_1.normalizeOptionalString)(tokens[1]) ?? "";
    if (!key || !value) {
        return {
            ok: false,
            error: exports.ACP_SET_USAGE,
        };
    }
    if (tokens.length > 3) {
        return {
            ok: false,
            error: exports.ACP_SET_USAGE,
        };
    }
    const sessionToken = (0, string_coerce_js_1.normalizeOptionalString)(tokens[2]);
    return {
        ok: true,
        value: {
            key,
            value,
            sessionToken,
        },
    };
}
function parseOptionalSingleTarget(tokens, usage) {
    if (tokens.length > 1) {
        return { ok: false, error: usage };
    }
    const token = (0, string_coerce_js_1.normalizeOptionalString)(tokens[0]) ?? "";
    return {
        ok: true,
        ...(token ? { sessionToken: token } : {}),
    };
}
function resolveAcpHelpText() {
    return [
        "ACP commands:",
        "-----",
        "/acp spawn [harness-id] [--mode persistent|oneshot] [--thread auto|here|off] [--bind here|off] [--cwd <path>] [--label <label>]",
        "/acp cancel [session-key|session-id|session-label]",
        "/acp steer [--session <session-key|session-id|session-label>] <instruction>",
        "/acp close [session-key|session-id|session-label]",
        "/acp status [session-key|session-id|session-label]",
        "/acp set-mode <mode> [session-key|session-id|session-label]",
        "/acp set <key> <value> [session-key|session-id|session-label]",
        "/acp cwd <path> [session-key|session-id|session-label]",
        "/acp permissions <profile> [session-key|session-id|session-label]",
        "/acp timeout <seconds> [session-key|session-id|session-label]",
        "/acp model <model-id> [session-key|session-id|session-label]",
        "/acp reset-options [session-key|session-id|session-label]",
        "/acp doctor",
        "/acp install",
        "/acp sessions",
        "",
        "Notes:",
        "- /acp spawn harness-id is an ACP runtime harness alias (for example codex), not an OpenClaw agents.list id.",
        "- Use --bind here to pin the current conversation to the ACP session without creating a child thread.",
        "- /focus and /unfocus also work with ACP session keys.",
        "- ACP dispatch of normal thread messages is controlled by acp.dispatch.enabled.",
    ].join("\n");
}
function formatRuntimeOptionsText(options) {
    const extras = options.backendExtras
        ? Object.entries(options.backendExtras)
            .toSorted(([a], [b]) => a.localeCompare(b))
            .map(([key, value]) => `${key}=${value}`)
            .join(", ")
        : "";
    const parts = [
        options.runtimeMode ? `runtimeMode=${options.runtimeMode}` : null,
        options.model ? `model=${options.model}` : null,
        options.cwd ? `cwd=${options.cwd}` : null,
        options.permissionProfile ? `permissionProfile=${options.permissionProfile}` : null,
        typeof options.timeoutSeconds === "number" ? `timeoutSeconds=${options.timeoutSeconds}` : null,
        extras ? `extras={${extras}}` : null,
    ].filter(Boolean);
    if (parts.length === 0) {
        return "(none)";
    }
    return parts.join(", ");
}
function formatAcpCapabilitiesText(controls) {
    if (controls.length === 0) {
        return "(none)";
    }
    return controls.toSorted().join(", ");
}
function resolveCommandRequestId(params) {
    const value = params.ctx.MessageSidFull ??
        params.ctx.MessageSid ??
        params.ctx.MessageSidFirst ??
        params.ctx.MessageSidLast;
    if (typeof value === "string") {
        const normalizedValue = (0, string_coerce_js_1.normalizeOptionalString)(value);
        if (normalizedValue) {
            return normalizedValue;
        }
    }
    if (typeof value === "number" || typeof value === "bigint") {
        return String(value);
    }
    return (0, node_crypto_1.randomUUID)();
}
function collectAcpErrorText(params) {
    return (0, error_text_js_1.toAcpRuntimeErrorText)({
        error: params.error,
        fallbackCode: params.fallbackCode,
        fallbackMessage: params.fallbackMessage,
    });
}
async function withAcpCommandErrorBoundary(params) {
    try {
        const result = await params.run();
        return params.onSuccess(result);
    }
    catch (error) {
        return stopWithText(collectAcpErrorText({
            error,
            fallbackCode: params.fallbackCode,
            fallbackMessage: params.fallbackMessage,
        }));
    }
}
