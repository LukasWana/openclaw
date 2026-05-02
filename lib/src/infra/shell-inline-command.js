"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.POWERSHELL_INLINE_COMMAND_FLAGS = exports.POSIX_INLINE_COMMAND_FLAGS = void 0;
exports.resolveInlineCommandMatch = resolveInlineCommandMatch;
const string_coerce_js_1 = require("../shared/string-coerce.js");
exports.POSIX_INLINE_COMMAND_FLAGS = new Set(["-lc", "-c", "--command"]);
exports.POWERSHELL_INLINE_COMMAND_FLAGS = new Set([
    "-c",
    "-command",
    "--command",
    "-f",
    "-file",
    "-encodedcommand",
    "-enc",
    "-e",
]);
function resolveInlineCommandMatch(argv, flags, options = {}) {
    for (let i = 1; i < argv.length; i += 1) {
        const token = argv[i]?.trim();
        if (!token) {
            continue;
        }
        const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(token);
        if (lower === "--") {
            break;
        }
        if (flags.has(lower)) {
            const valueTokenIndex = i + 1 < argv.length ? i + 1 : null;
            const command = argv[i + 1]?.trim();
            return { command: command ? command : null, valueTokenIndex };
        }
        if (options.allowCombinedC && /^-[^-]*c[^-]*$/i.test(token)) {
            const commandIndex = lower.indexOf("c");
            const inline = token.slice(commandIndex + 1).trim();
            if (inline) {
                return { command: inline, valueTokenIndex: i };
            }
            const valueTokenIndex = i + 1 < argv.length ? i + 1 : null;
            const command = argv[i + 1]?.trim();
            return { command: command ? command : null, valueTokenIndex };
        }
    }
    return { command: null, valueTokenIndex: null };
}
