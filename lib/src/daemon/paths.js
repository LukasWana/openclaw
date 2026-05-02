"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveHomeDir = resolveHomeDir;
exports.resolveUserPathWithHome = resolveUserPathWithHome;
exports.resolveGatewayStateDir = resolveGatewayStateDir;
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const constants_js_1 = require("./constants.js");
const windowsAbsolutePath = /^[a-zA-Z]:[\\/]/;
const windowsUncPath = /^\\\\/;
function resolveHomeDir(env) {
    const home = (0, string_coerce_js_1.normalizeOptionalString)(env.HOME) || (0, string_coerce_js_1.normalizeOptionalString)(env.USERPROFILE);
    if (!home) {
        throw new Error("Missing HOME");
    }
    return home;
}
function resolveUserPathWithHome(input, home) {
    const trimmed = input.trim();
    if (!trimmed) {
        return trimmed;
    }
    if (trimmed.startsWith("~")) {
        if (!home) {
            throw new Error("Missing HOME");
        }
        const expanded = trimmed.replace(/^~(?=$|[\\/])/, home);
        return node_path_1.default.resolve(expanded);
    }
    if (windowsAbsolutePath.test(trimmed) || windowsUncPath.test(trimmed)) {
        return trimmed;
    }
    return node_path_1.default.resolve(trimmed);
}
function resolveGatewayStateDir(env) {
    const override = (0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_STATE_DIR);
    if (override) {
        const home = override.startsWith("~") ? resolveHomeDir(env) : undefined;
        return resolveUserPathWithHome(override, home);
    }
    const home = resolveHomeDir(env);
    const suffix = (0, constants_js_1.resolveGatewayProfileSuffix)(env.OPENCLAW_PROFILE);
    return node_path_1.default.join(home, `.openclaw${suffix}`);
}
