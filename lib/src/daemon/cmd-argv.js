"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.quoteCmdScriptArg = quoteCmdScriptArg;
exports.unescapeCmdScriptArg = unescapeCmdScriptArg;
exports.parseCmdScriptCommandLine = parseCmdScriptCommandLine;
const arg_split_js_1 = require("./arg-split.js");
const cmd_set_js_1 = require("./cmd-set.js");
function quoteCmdScriptArg(value) {
    (0, cmd_set_js_1.assertNoCmdLineBreak)(value, "Command argument");
    if (!value) {
        return '""';
    }
    const escaped = value.replace(/"/g, '\\"').replace(/%/g, "%%").replace(/!/g, "^!");
    if (!/[ \t"&|<>^()%!]/g.test(value)) {
        return escaped;
    }
    return `"${escaped}"`;
}
function unescapeCmdScriptArg(value) {
    return value.replace(/\^!/g, "!").replace(/%%/g, "%");
}
function parseCmdScriptCommandLine(value) {
    // Script renderer escapes quotes (`\"`) and cmd expansions (`%%`, `^!`).
    // Keep all other backslashes literal so Windows drive/UNC paths survive.
    return (0, arg_split_js_1.splitArgsPreservingQuotes)(value, { escapeMode: "backslash-quote-only" }).map(unescapeCmdScriptArg);
}
