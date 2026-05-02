"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.takeCliRootOptionValue = takeCliRootOptionValue;
const cli_root_options_js_1 = require("../infra/cli-root-options.js");
function takeCliRootOptionValue(raw, next) {
    if (raw.includes("=")) {
        const [, value] = raw.split("=", 2);
        const trimmed = (value ?? "").trim();
        return { value: trimmed || null, consumedNext: false };
    }
    const consumedNext = (0, cli_root_options_js_1.isValueToken)(next);
    const trimmed = consumedNext ? next.trim() : "";
    return { value: trimmed || null, consumedNext };
}
