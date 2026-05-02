"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseCliProfileArgs = parseCliProfileArgs;
exports.applyCliProfileEnv = applyCliProfileEnv;
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const cli_root_options_js_1 = require("../infra/cli-root-options.js");
const home_dir_js_1 = require("../infra/home-dir.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const argv_invocation_js_1 = require("./argv-invocation.js");
const profile_utils_js_1 = require("./profile-utils.js");
const root_option_forward_js_1 = require("./root-option-forward.js");
const root_option_value_js_1 = require("./root-option-value.js");
function parseCliProfileArgs(argv) {
    if (argv.length < 2) {
        return { ok: true, profile: null, argv };
    }
    const out = argv.slice(0, 2);
    let profile = null;
    let sawDev = false;
    const args = argv.slice(2);
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (arg === undefined) {
            continue;
        }
        if (arg === cli_root_options_js_1.FLAG_TERMINATOR) {
            out.push(arg, ...args.slice(i + 1));
            break;
        }
        if (arg === "--dev") {
            if ((0, argv_invocation_js_1.resolveCliArgvInvocation)(out).primary === "gateway") {
                out.push(arg);
                continue;
            }
            if (profile && profile !== "dev") {
                return { ok: false, error: "Cannot combine --dev with --profile" };
            }
            sawDev = true;
            profile = "dev";
            continue;
        }
        if (arg === "--profile" || arg.startsWith("--profile=")) {
            if (sawDev) {
                return { ok: false, error: "Cannot combine --dev with --profile" };
            }
            const next = args[i + 1];
            const { value, consumedNext } = (0, root_option_value_js_1.takeCliRootOptionValue)(arg, next);
            if (consumedNext) {
                i += 1;
            }
            if (!value) {
                return { ok: false, error: "--profile requires a value" };
            }
            if (!(0, profile_utils_js_1.isValidProfileName)(value)) {
                return {
                    ok: false,
                    error: 'Invalid --profile (use letters, numbers, "_", "-" only)',
                };
            }
            profile = value;
            continue;
        }
        const consumedRootOption = (0, root_option_forward_js_1.forwardConsumedCliRootOption)(args, i, out);
        if (consumedRootOption > 0) {
            i += consumedRootOption - 1;
            continue;
        }
        out.push(arg);
    }
    return { ok: true, profile, argv: out };
}
function resolveProfileStateDir(profile, env, homedir) {
    const suffix = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(profile) === "default" ? "" : `-${profile}`;
    return node_path_1.default.join((0, home_dir_js_1.resolveRequiredHomeDir)(env, homedir), `.openclaw${suffix}`);
}
function applyCliProfileEnv(params) {
    const env = params.env ?? process.env;
    const homedir = params.homedir ?? node_os_1.default.homedir;
    const profile = params.profile.trim();
    if (!profile) {
        return;
    }
    // Convenience only: fill defaults, never override explicit env values.
    env.OPENCLAW_PROFILE = profile;
    const existingStateDir = (0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_STATE_DIR);
    const stateDir = existingStateDir || resolveProfileStateDir(profile, env, homedir);
    if (!existingStateDir) {
        env.OPENCLAW_STATE_DIR = stateDir;
    }
    if (!(0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_CONFIG_PATH)) {
        env.OPENCLAW_CONFIG_PATH = node_path_1.default.join(stateDir, "openclaw.json");
    }
    if (profile === "dev" && !env.OPENCLAW_GATEWAY_PORT?.trim()) {
        env.OPENCLAW_GATEWAY_PORT = "19001";
    }
}
