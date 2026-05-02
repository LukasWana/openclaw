"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveGatewayDevMode = void 0;
exports.buildGatewayInstallPlan = buildGatewayInstallPlan;
exports.gatewayInstallErrorHint = gatewayInstallErrorHint;
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const command_format_js_1 = require("../cli/command-format.js");
const state_dir_dotenv_js_1 = require("../config/state-dir-dotenv.js");
const constants_js_1 = require("../daemon/constants.js");
const program_args_js_1 = require("../daemon/program-args.js");
const service_env_js_1 = require("../daemon/service-env.js");
const host_env_security_js_1 = require("../infra/host-env-security.js");
const daemon_install_plan_shared_js_1 = require("./daemon-install-plan.shared.js");
var daemon_install_plan_shared_js_2 = require("./daemon-install-plan.shared.js");
Object.defineProperty(exports, "resolveGatewayDevMode", { enumerable: true, get: function () { return daemon_install_plan_shared_js_2.resolveGatewayDevMode; } });
const MANAGED_SERVICE_ENV_KEYS_VAR = "OPENCLAW_SERVICE_MANAGED_ENV_KEYS";
let daemonInstallAuthProfileSourceRuntimePromise;
let daemonInstallAuthProfileStoreRuntimePromise;
function loadDaemonInstallAuthProfileSourceRuntime() {
    daemonInstallAuthProfileSourceRuntimePromise ?? (daemonInstallAuthProfileSourceRuntimePromise = Promise.resolve().then(() => __importStar(require("./daemon-install-auth-profiles-source.runtime.js"))));
    return daemonInstallAuthProfileSourceRuntimePromise;
}
function loadDaemonInstallAuthProfileStoreRuntime() {
    daemonInstallAuthProfileStoreRuntimePromise ?? (daemonInstallAuthProfileStoreRuntimePromise = Promise.resolve().then(() => __importStar(require("./daemon-install-auth-profiles-store.runtime.js"))));
    return daemonInstallAuthProfileStoreRuntimePromise;
}
async function collectAuthProfileServiceEnvVars(params) {
    let authStore = params.authStore;
    if (!authStore) {
        // Keep the daemon install cold path cheap when there is no auth store to read.
        const { hasAnyAuthProfileStoreSource } = await loadDaemonInstallAuthProfileSourceRuntime();
        if (!hasAnyAuthProfileStoreSource()) {
            return {};
        }
        const { loadAuthProfileStoreForSecretsRuntime } = await loadDaemonInstallAuthProfileStoreRuntime();
        authStore = loadAuthProfileStoreForSecretsRuntime();
    }
    if (!authStore) {
        return {};
    }
    const entries = {};
    for (const credential of Object.values(authStore.profiles)) {
        const ref = credential.type === "api_key"
            ? credential.keyRef
            : credential.type === "token"
                ? credential.tokenRef
                : undefined;
        if (!ref || ref.source !== "env") {
            continue;
        }
        const key = (0, host_env_security_js_1.normalizeEnvVarKey)(ref.id, { portable: true });
        if (!key) {
            continue;
        }
        if ((0, host_env_security_js_1.isDangerousHostEnvVarName)(key) || (0, host_env_security_js_1.isDangerousHostEnvOverrideVarName)(key)) {
            params.warn?.(`Auth profile env ref "${key}" blocked by host-env security policy`, "Auth profile");
            continue;
        }
        const value = params.env[key]?.trim();
        if (!value) {
            continue;
        }
        entries[key] = value;
    }
    return entries;
}
function mergeServicePath(nextPath, existingPath, tmpDir) {
    const segments = [];
    const seen = new Set();
    const normalizedTmpDirs = [tmpDir, node_os_1.default.tmpdir()]
        .map((value) => value?.trim())
        .filter((value) => Boolean(value))
        .map((value) => node_path_1.default.resolve(value));
    const shouldPreservePathSegment = (segment) => {
        if (!node_path_1.default.isAbsolute(segment)) {
            return false;
        }
        const resolved = node_path_1.default.resolve(segment);
        return !normalizedTmpDirs.some((tmpRoot) => resolved === tmpRoot || resolved.startsWith(`${tmpRoot}${node_path_1.default.sep}`));
    };
    const addPath = (value, options) => {
        if (typeof value !== "string" || value.trim().length === 0) {
            return;
        }
        for (const segment of value.split(node_path_1.default.delimiter)) {
            const trimmed = segment.trim();
            if (options?.preserve && !shouldPreservePathSegment(trimmed)) {
                continue;
            }
            if (!trimmed || seen.has(trimmed)) {
                continue;
            }
            seen.add(trimmed);
            segments.push(trimmed);
        }
    };
    addPath(nextPath);
    addPath(existingPath, { preserve: true });
    return segments.length > 0 ? segments.join(node_path_1.default.delimiter) : undefined;
}
function readManagedServiceEnvKeys(existingEnvironment) {
    if (!existingEnvironment) {
        return new Set();
    }
    for (const [rawKey, rawValue] of Object.entries(existingEnvironment)) {
        const key = (0, host_env_security_js_1.normalizeEnvVarKey)(rawKey, { portable: true });
        if (!key || key.toUpperCase() !== MANAGED_SERVICE_ENV_KEYS_VAR) {
            continue;
        }
        return new Set(rawValue?.split(",").flatMap((value) => {
            const normalized = (0, host_env_security_js_1.normalizeEnvVarKey)(value, { portable: true });
            return normalized ? [normalized.toUpperCase()] : [];
        }) ?? []);
    }
    return new Set();
}
function formatManagedServiceEnvKeys(managedEnvironment) {
    const keys = Object.keys(managedEnvironment)
        .flatMap((key) => {
        const normalized = (0, host_env_security_js_1.normalizeEnvVarKey)(key, { portable: true });
        return normalized ? [normalized.toUpperCase()] : [];
    })
        .toSorted();
    return keys.length > 0 ? keys.join(",") : undefined;
}
function collectPreservedExistingServiceEnvVars(existingEnvironment, managedServiceEnvKeys) {
    if (!existingEnvironment) {
        return {};
    }
    const preserved = {};
    for (const [rawKey, rawValue] of Object.entries(existingEnvironment)) {
        const key = (0, host_env_security_js_1.normalizeEnvVarKey)(rawKey, { portable: true });
        if (!key) {
            continue;
        }
        const upper = key.toUpperCase();
        if (upper === "HOME" ||
            upper === "PATH" ||
            upper === "TMPDIR" ||
            upper.startsWith("OPENCLAW_")) {
            continue;
        }
        if (managedServiceEnvKeys.has(upper)) {
            continue;
        }
        if ((0, host_env_security_js_1.isDangerousHostEnvVarName)(key) || (0, host_env_security_js_1.isDangerousHostEnvOverrideVarName)(key)) {
            continue;
        }
        const value = rawValue?.trim();
        if (!value) {
            continue;
        }
        preserved[key] = value;
    }
    return preserved;
}
async function buildGatewayInstallEnvironment(params) {
    const managedEnvironment = {
        ...(0, state_dir_dotenv_js_1.collectDurableServiceEnvVars)({
            env: params.env,
            config: params.config,
        }),
        ...(await collectAuthProfileServiceEnvVars({
            env: params.env,
            authStore: params.authStore,
            warn: params.warn,
        })),
    };
    const environment = {
        ...collectPreservedExistingServiceEnvVars(params.existingEnvironment, readManagedServiceEnvKeys(params.existingEnvironment)),
        ...managedEnvironment,
    };
    Object.assign(environment, params.serviceEnvironment);
    const mergedPath = mergeServicePath(params.serviceEnvironment.PATH, params.existingEnvironment?.PATH, params.serviceEnvironment.TMPDIR);
    if (mergedPath) {
        environment.PATH = mergedPath;
    }
    const managedServiceEnvKeys = formatManagedServiceEnvKeys(managedEnvironment);
    if (managedServiceEnvKeys) {
        environment[MANAGED_SERVICE_ENV_KEYS_VAR] = managedServiceEnvKeys;
    }
    return environment;
}
async function buildGatewayInstallPlan(params) {
    const { devMode, nodePath } = await (0, daemon_install_plan_shared_js_1.resolveDaemonInstallRuntimeInputs)({
        env: params.env,
        runtime: params.runtime,
        devMode: params.devMode,
        nodePath: params.nodePath,
    });
    const { programArguments, workingDirectory } = await (0, program_args_js_1.resolveGatewayProgramArguments)({
        port: params.port,
        dev: devMode,
        runtime: params.runtime,
        nodePath,
    });
    await (0, daemon_install_plan_shared_js_1.emitDaemonInstallRuntimeWarning)({
        env: params.env,
        runtime: params.runtime,
        programArguments,
        warn: params.warn,
        title: "Gateway runtime",
    });
    const serviceEnvironment = (0, service_env_js_1.buildServiceEnvironment)({
        env: params.env,
        port: params.port,
        launchdLabel: process.platform === "darwin"
            ? (0, constants_js_1.resolveGatewayLaunchAgentLabel)(params.env.OPENCLAW_PROFILE)
            : undefined,
        extraPathDirs: (0, daemon_install_plan_shared_js_1.resolveDaemonNodeBinDir)(nodePath),
    });
    // Lowest to highest: preserved custom vars, durable config, auth env refs, generated service env.
    return {
        programArguments,
        workingDirectory,
        environment: await buildGatewayInstallEnvironment({
            env: params.env,
            config: params.config,
            authStore: params.authStore,
            warn: params.warn,
            serviceEnvironment,
            existingEnvironment: params.existingEnvironment,
        }),
    };
}
function gatewayInstallErrorHint(platform = process.platform) {
    return platform === "win32"
        ? "Tip: native Windows now falls back to a per-user Startup-folder login item when Scheduled Task creation is denied; if install still fails, rerun from an elevated PowerShell or skip service install."
        : `Tip: rerun \`${(0, command_format_js_1.formatCliCommand)("openclaw gateway install")}\` after fixing the error.`;
}
