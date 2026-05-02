"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasControlCommand = hasControlCommand;
exports.isControlCommandMessage = isControlCommandMessage;
exports.hasInlineCommandTokens = hasInlineCommandTokens;
exports.shouldComputeCommandAuthorized = shouldComputeCommandAuthorized;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const commands_registry_list_js_1 = require("./commands-registry-list.js");
const commands_registry_normalize_js_1 = require("./commands-registry-normalize.js");
const abort_primitives_js_1 = require("./reply/abort-primitives.js");
const strip_inbound_meta_js_1 = require("./reply/strip-inbound-meta.js");
function hasControlCommand(text, cfg, options) {
    if (!text) {
        return false;
    }
    const trimmed = text.trim();
    if (!trimmed) {
        return false;
    }
    const stripped = (0, strip_inbound_meta_js_1.stripInboundMetadata)(trimmed);
    if (!stripped) {
        return false;
    }
    const normalizedBody = (0, commands_registry_normalize_js_1.normalizeCommandBody)(stripped, options);
    if (!normalizedBody) {
        return false;
    }
    const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalizedBody);
    const commands = cfg ? (0, commands_registry_list_js_1.listChatCommandsForConfig)(cfg) : (0, commands_registry_list_js_1.listChatCommands)();
    for (const command of commands) {
        for (const alias of command.textAliases) {
            const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(alias);
            if (!normalized) {
                continue;
            }
            if (lowered === normalized) {
                return true;
            }
            if (command.acceptsArgs && lowered.startsWith(normalized)) {
                const nextChar = normalizedBody.charAt(normalized.length);
                if (nextChar && /\s/.test(nextChar)) {
                    return true;
                }
            }
        }
    }
    return false;
}
function isControlCommandMessage(text, cfg, options) {
    if (!text) {
        return false;
    }
    const trimmed = text.trim();
    if (!trimmed) {
        return false;
    }
    if (hasControlCommand(trimmed, cfg, options)) {
        return true;
    }
    const stripped = (0, strip_inbound_meta_js_1.stripInboundMetadata)(trimmed);
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)((0, commands_registry_normalize_js_1.normalizeCommandBody)(stripped, options)) ?? "";
    return (0, abort_primitives_js_1.isAbortTrigger)(normalized);
}
/**
 * Coarse detection for inline directives/shortcuts (e.g. "hey /status") so channel monitors
 * can decide whether to compute CommandAuthorized for a message.
 *
 * This intentionally errs on the side of false positives; CommandAuthorized only gates
 * command/directive execution, not normal chat replies.
 */
function hasInlineCommandTokens(text) {
    const body = text ?? "";
    if (!body.trim()) {
        return false;
    }
    return /(?:^|\s)[/!][a-z]/i.test(body);
}
function shouldComputeCommandAuthorized(text, cfg, options) {
    return isControlCommandMessage(text, cfg, options) || hasInlineCommandTokens(text);
}
