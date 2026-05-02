"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildNodeShellCommand = buildNodeShellCommand;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function buildNodeShellCommand(command, platform) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((platform ?? "").trim());
    if (normalized.startsWith("win")) {
        return ["cmd.exe", "/d", "/s", "/c", command];
    }
    return ["/bin/sh", "-lc", command];
}
