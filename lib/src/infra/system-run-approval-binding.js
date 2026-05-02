"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeSystemRunApprovalPlan = normalizeSystemRunApprovalPlan;
exports.buildSystemRunApprovalEnvBinding = buildSystemRunApprovalEnvBinding;
exports.buildSystemRunApprovalBinding = buildSystemRunApprovalBinding;
exports.matchSystemRunApprovalEnvHash = matchSystemRunApprovalEnvHash;
exports.matchSystemRunApprovalBinding = matchSystemRunApprovalBinding;
exports.missingSystemRunApprovalBinding = missingSystemRunApprovalBinding;
exports.toSystemRunApprovalMismatchError = toSystemRunApprovalMismatchError;
const node_crypto_1 = __importDefault(require("node:crypto"));
const host_env_security_js_1 = require("./host-env-security.js");
const system_run_normalize_js_1 = require("./system-run-normalize.js");
function normalizeSystemRunApprovalFileOperand(value) {
    if (value === undefined) {
        return undefined;
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return null;
    }
    const candidate = value;
    const argvIndex = typeof candidate.argvIndex === "number" &&
        Number.isInteger(candidate.argvIndex) &&
        candidate.argvIndex >= 0
        ? candidate.argvIndex
        : null;
    const filePath = (0, system_run_normalize_js_1.normalizeNonEmptyString)(candidate.path);
    const sha256 = (0, system_run_normalize_js_1.normalizeNonEmptyString)(candidate.sha256);
    if (argvIndex === null || !filePath || !sha256) {
        return null;
    }
    return {
        argvIndex,
        path: filePath,
        sha256,
    };
}
function normalizeSystemRunApprovalPlan(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return null;
    }
    const candidate = value;
    const argv = (0, system_run_normalize_js_1.normalizeStringArray)(candidate.argv);
    if (argv.length === 0) {
        return null;
    }
    const mutableFileOperand = normalizeSystemRunApprovalFileOperand(candidate.mutableFileOperand);
    if (candidate.mutableFileOperand !== undefined && mutableFileOperand === null) {
        return null;
    }
    const commandText = (0, system_run_normalize_js_1.normalizeNonEmptyString)(candidate.commandText) ?? (0, system_run_normalize_js_1.normalizeNonEmptyString)(candidate.rawCommand);
    if (!commandText) {
        return null;
    }
    return {
        argv,
        cwd: (0, system_run_normalize_js_1.normalizeNonEmptyString)(candidate.cwd),
        commandText,
        commandPreview: (0, system_run_normalize_js_1.normalizeNonEmptyString)(candidate.commandPreview),
        agentId: (0, system_run_normalize_js_1.normalizeNonEmptyString)(candidate.agentId),
        sessionKey: (0, system_run_normalize_js_1.normalizeNonEmptyString)(candidate.sessionKey),
        mutableFileOperand: mutableFileOperand ?? undefined,
    };
}
function normalizeSystemRunEnvEntries(env) {
    if (!env || typeof env !== "object" || Array.isArray(env)) {
        return [];
    }
    const entries = [];
    for (const [rawKey, rawValue] of Object.entries(env)) {
        if (typeof rawValue !== "string") {
            continue;
        }
        const key = (0, host_env_security_js_1.normalizeHostOverrideEnvVarKey)(rawKey);
        if (!key) {
            continue;
        }
        entries.push([key, rawValue]);
    }
    entries.sort((a, b) => a[0].localeCompare(b[0]));
    return entries;
}
function hashSystemRunEnvEntries(entries) {
    if (entries.length === 0) {
        return null;
    }
    return node_crypto_1.default.createHash("sha256").update(JSON.stringify(entries)).digest("hex");
}
function buildSystemRunApprovalEnvBinding(env) {
    const entries = normalizeSystemRunEnvEntries(env);
    return {
        envHash: hashSystemRunEnvEntries(entries),
        envKeys: entries.map(([key]) => key),
    };
}
function buildSystemRunApprovalBinding(params) {
    const envBinding = buildSystemRunApprovalEnvBinding(params.env);
    return {
        binding: {
            argv: (0, system_run_normalize_js_1.normalizeStringArray)(params.argv),
            cwd: (0, system_run_normalize_js_1.normalizeNonEmptyString)(params.cwd),
            agentId: (0, system_run_normalize_js_1.normalizeNonEmptyString)(params.agentId),
            sessionKey: (0, system_run_normalize_js_1.normalizeNonEmptyString)(params.sessionKey),
            envHash: envBinding.envHash,
        },
        envKeys: envBinding.envKeys,
    };
}
function argvMatches(expectedArgv, actualArgv) {
    if (expectedArgv.length === 0 || expectedArgv.length !== actualArgv.length) {
        return false;
    }
    for (let i = 0; i < expectedArgv.length; i += 1) {
        if (expectedArgv[i] !== actualArgv[i]) {
            return false;
        }
    }
    return true;
}
const APPROVAL_REQUEST_MISMATCH_MESSAGE = "approval id does not match request";
function requestMismatch(details) {
    return {
        ok: false,
        code: "APPROVAL_REQUEST_MISMATCH",
        message: APPROVAL_REQUEST_MISMATCH_MESSAGE,
        details,
    };
}
function matchSystemRunApprovalEnvHash(params) {
    // Fail closed if callers provide inconsistent hash/key state. This guards against
    // normalization drift between approval and execution paths.
    if (!params.expectedEnvHash && !params.actualEnvHash && params.actualEnvKeys.length > 0) {
        return {
            ok: false,
            code: "APPROVAL_ENV_BINDING_MISSING",
            message: "approval id missing env binding for requested env overrides",
            details: { envKeys: params.actualEnvKeys },
        };
    }
    if (!params.expectedEnvHash && !params.actualEnvHash) {
        return { ok: true };
    }
    if (!params.expectedEnvHash && params.actualEnvHash) {
        return {
            ok: false,
            code: "APPROVAL_ENV_BINDING_MISSING",
            message: "approval id missing env binding for requested env overrides",
            details: { envKeys: params.actualEnvKeys },
        };
    }
    if (params.expectedEnvHash !== params.actualEnvHash) {
        return {
            ok: false,
            code: "APPROVAL_ENV_MISMATCH",
            message: "approval id env binding mismatch",
            details: {
                envKeys: params.actualEnvKeys,
                expectedEnvHash: params.expectedEnvHash,
                actualEnvHash: params.actualEnvHash,
            },
        };
    }
    return { ok: true };
}
function matchSystemRunApprovalBinding(params) {
    if (!argvMatches(params.expected.argv, params.actual.argv)) {
        return requestMismatch();
    }
    if (params.expected.cwd !== params.actual.cwd) {
        return requestMismatch();
    }
    if (params.expected.agentId !== params.actual.agentId) {
        return requestMismatch();
    }
    if (params.expected.sessionKey !== params.actual.sessionKey) {
        return requestMismatch();
    }
    return matchSystemRunApprovalEnvHash({
        expectedEnvHash: params.expected.envHash,
        actualEnvHash: params.actual.envHash,
        actualEnvKeys: params.actualEnvKeys,
    });
}
function missingSystemRunApprovalBinding(params) {
    return requestMismatch({
        envKeys: params.actualEnvKeys,
    });
}
function toSystemRunApprovalMismatchError(params) {
    const details = {
        code: params.match.code,
        runId: params.runId,
    };
    if (params.match.details) {
        Object.assign(details, params.match.details);
    }
    return {
        ok: false,
        message: params.match.message,
        details,
    };
}
