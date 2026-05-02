"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runSecretsAudit = runSecretsAudit;
exports.resolveSecretsAuditExitCode = resolveSecretsAuditExitCode;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const model_auth_markers_js_1 = require("../agents/model-auth-markers.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const config_js_1 = require("../config/config.js");
const types_secrets_js_1 = require("../config/types.secrets.js");
const types_secrets_js_2 = require("../config/types.secrets.js");
const errors_js_1 = require("../infra/errors.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const run_with_concurrency_js_1 = require("../utils/run-with-concurrency.js");
const auth_profiles_scan_js_1 = require("./auth-profiles-scan.js");
const config_io_js_1 = require("./config-io.js");
const exec_resolution_policy_js_1 = require("./exec-resolution-policy.js");
const provider_env_vars_js_1 = require("./provider-env-vars.js");
const ref_contract_js_1 = require("./ref-contract.js");
const resolve_js_1 = require("./resolve.js");
const secret_value_js_1 = require("./secret-value.js");
const shared_js_1 = require("./shared.js");
const storage_scan_js_1 = require("./storage-scan.js");
const target_registry_js_1 = require("./target-registry.js");
const REF_RESOLVE_FALLBACK_CONCURRENCY = 8;
const MAX_AUDIT_MODELS_JSON_BYTES = 5 * 1024 * 1024;
const ALWAYS_SENSITIVE_MODEL_PROVIDER_HEADER_NAMES = new Set([
    "authorization",
    "proxy-authorization",
    "x-api-key",
    "api-key",
    "apikey",
    "x-auth-token",
    "auth-token",
    "x-access-token",
    "access-token",
    "x-secret-key",
    "secret-key",
]);
const SENSITIVE_MODEL_PROVIDER_HEADER_NAME_FRAGMENTS = [
    "api-key",
    "apikey",
    "token",
    "secret",
    "password",
    "credential",
];
function isLikelySensitiveModelProviderHeaderName(value) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value);
    if (!normalized) {
        return false;
    }
    if (ALWAYS_SENSITIVE_MODEL_PROVIDER_HEADER_NAMES.has(normalized)) {
        return true;
    }
    return SENSITIVE_MODEL_PROVIDER_HEADER_NAME_FRAGMENTS.some((fragment) => normalized.includes(fragment));
}
function addFinding(collector, finding) {
    collector.findings.push(finding);
}
function collectProviderRefPath(collector, providerId, configPath) {
    const key = (0, model_selection_js_1.normalizeProviderId)(providerId);
    const existing = collector.configProviderRefPaths.get(key);
    if (existing) {
        existing.push(configPath);
        return;
    }
    collector.configProviderRefPaths.set(key, [configPath]);
}
function trackAuthProviderState(collector, provider, mode) {
    const key = (0, model_selection_js_1.normalizeProviderId)(provider);
    const existing = collector.authProviderState.get(key);
    if (existing) {
        existing.hasUsableStaticOrOAuth = true;
        existing.modes.add(mode);
        return;
    }
    collector.authProviderState.set(key, {
        hasUsableStaticOrOAuth: true,
        modes: new Set([mode]),
    });
}
function collectEnvPlaintext(params) {
    if (!node_fs_1.default.existsSync(params.envPath)) {
        return;
    }
    params.collector.filesScanned.add(params.envPath);
    const knownKeys = new Set((0, provider_env_vars_js_1.listKnownSecretEnvVarNames)());
    const raw = node_fs_1.default.readFileSync(params.envPath, "utf8");
    const lines = raw.split(/\r?\n/);
    for (const line of lines) {
        const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
        if (!match) {
            continue;
        }
        const key = match[1] ?? "";
        if (!knownKeys.has(key)) {
            continue;
        }
        const value = (0, storage_scan_js_1.parseEnvAssignmentValue)(match[2] ?? "");
        if (!value) {
            continue;
        }
        addFinding(params.collector, {
            code: "PLAINTEXT_FOUND",
            severity: "warn",
            file: params.envPath,
            jsonPath: `$env.${key}`,
            message: `Potential secret found in .env (${key}).`,
        });
    }
}
function collectConfigSecrets(params) {
    const defaults = params.config.secrets?.defaults;
    for (const target of (0, target_registry_js_1.discoverConfigSecretTargets)(params.config)) {
        if (!target.entry.includeInAudit) {
            continue;
        }
        const { ref } = (0, types_secrets_js_2.resolveSecretInputRef)({
            value: target.value,
            refValue: target.refValue,
            defaults,
        });
        if (ref) {
            params.collector.refAssignments.push({
                file: params.configPath,
                path: target.path,
                ref,
                expected: target.entry.expectedResolvedValue,
                provider: target.providerId,
            });
            if (target.entry.trackProviderShadowing && target.providerId) {
                collectProviderRefPath(params.collector, target.providerId, target.path);
            }
            continue;
        }
        const hasPlaintext = (0, secret_value_js_1.hasConfiguredPlaintextSecretValue)(target.value, target.entry.expectedResolvedValue);
        if (target.entry.id === "models.providers.*.headers.*" &&
            !isLikelySensitiveModelProviderHeaderName(target.pathSegments.at(-1) ?? "")) {
            continue;
        }
        if (!hasPlaintext) {
            continue;
        }
        addFinding(params.collector, {
            code: "PLAINTEXT_FOUND",
            severity: "warn",
            file: params.configPath,
            jsonPath: target.path,
            message: `${target.path} is stored as plaintext.`,
            provider: target.providerId,
        });
    }
}
function collectAuthStoreSecrets(params) {
    if (!node_fs_1.default.existsSync(params.authStorePath)) {
        return;
    }
    params.collector.filesScanned.add(params.authStorePath);
    const parsedResult = (0, storage_scan_js_1.readJsonObjectIfExists)(params.authStorePath);
    if (parsedResult.error) {
        addFinding(params.collector, {
            code: "REF_UNRESOLVED",
            severity: "error",
            file: params.authStorePath,
            jsonPath: "<root>",
            message: `Invalid JSON in auth-profiles store: ${parsedResult.error}`,
        });
        return;
    }
    const parsed = parsedResult.value;
    if (!parsed || !(0, shared_js_1.isRecord)(parsed.profiles)) {
        return;
    }
    for (const entry of (0, auth_profiles_scan_js_1.iterateAuthProfileCredentials)(parsed.profiles)) {
        if (entry.kind === "api_key" || entry.kind === "token") {
            const { ref } = (0, types_secrets_js_2.resolveSecretInputRef)({
                value: entry.value,
                refValue: entry.refValue,
                defaults: params.defaults,
            });
            if (ref) {
                params.collector.refAssignments.push({
                    file: params.authStorePath,
                    path: `profiles.${entry.profileId}.${entry.valueField}`,
                    ref,
                    expected: "string",
                    provider: entry.provider,
                });
                trackAuthProviderState(params.collector, entry.provider, entry.kind);
            }
            if ((0, shared_js_1.isNonEmptyString)(entry.value)) {
                addFinding(params.collector, {
                    code: "PLAINTEXT_FOUND",
                    severity: "warn",
                    file: params.authStorePath,
                    jsonPath: `profiles.${entry.profileId}.${entry.valueField}`,
                    message: entry.kind === "api_key"
                        ? "Auth profile API key is stored as plaintext."
                        : "Auth profile token is stored as plaintext.",
                    provider: entry.provider,
                    profileId: entry.profileId,
                });
                trackAuthProviderState(params.collector, entry.provider, entry.kind);
            }
            continue;
        }
        if (entry.hasAccess || entry.hasRefresh) {
            addFinding(params.collector, {
                code: "LEGACY_RESIDUE",
                severity: "info",
                file: params.authStorePath,
                jsonPath: `profiles.${entry.profileId}`,
                message: "OAuth credentials are present (out of scope for static SecretRef migration).",
                provider: entry.provider,
                profileId: entry.profileId,
            });
            trackAuthProviderState(params.collector, entry.provider, "oauth");
        }
    }
}
function collectAuthJsonResidue(params) {
    for (const authJsonPath of (0, storage_scan_js_1.listLegacyAuthJsonPaths)(params.stateDir)) {
        params.collector.filesScanned.add(authJsonPath);
        const parsedResult = (0, storage_scan_js_1.readJsonObjectIfExists)(authJsonPath);
        if (parsedResult.error) {
            addFinding(params.collector, {
                code: "REF_UNRESOLVED",
                severity: "error",
                file: authJsonPath,
                jsonPath: "<root>",
                message: `Invalid JSON in legacy auth.json: ${parsedResult.error}`,
            });
            continue;
        }
        const parsed = parsedResult.value;
        if (!parsed) {
            continue;
        }
        for (const [providerId, value] of Object.entries(parsed)) {
            if (!(0, shared_js_1.isRecord)(value)) {
                continue;
            }
            if (value.type === "api_key" && (0, shared_js_1.isNonEmptyString)(value.key)) {
                addFinding(params.collector, {
                    code: "LEGACY_RESIDUE",
                    severity: "warn",
                    file: authJsonPath,
                    jsonPath: providerId,
                    message: "Legacy auth.json contains static api_key credentials.",
                    provider: providerId,
                });
            }
        }
    }
}
function collectModelsJsonSecrets(params) {
    if (!node_fs_1.default.existsSync(params.modelsJsonPath)) {
        return;
    }
    params.collector.filesScanned.add(params.modelsJsonPath);
    const parsedResult = (0, storage_scan_js_1.readJsonObjectIfExists)(params.modelsJsonPath, {
        requireRegularFile: true,
        maxBytes: MAX_AUDIT_MODELS_JSON_BYTES,
    });
    if (parsedResult.error) {
        addFinding(params.collector, {
            code: "REF_UNRESOLVED",
            severity: "error",
            file: params.modelsJsonPath,
            jsonPath: "<root>",
            message: `Invalid JSON in models.json: ${parsedResult.error}`,
        });
        return;
    }
    const parsed = parsedResult.value;
    if (!parsed || !(0, shared_js_1.isRecord)(parsed.providers)) {
        return;
    }
    for (const [providerId, providerValue] of Object.entries(parsed.providers)) {
        if (!(0, shared_js_1.isRecord)(providerValue)) {
            continue;
        }
        const apiKey = providerValue.apiKey;
        if ((0, types_secrets_js_1.coerceSecretRef)(apiKey)) {
            addFinding(params.collector, {
                code: "REF_UNRESOLVED",
                severity: "error",
                file: params.modelsJsonPath,
                jsonPath: `providers.${providerId}.apiKey`,
                message: "models.json contains an unresolved SecretRef object; regenerate models.json.",
                provider: providerId,
            });
        }
        else if ((0, shared_js_1.isNonEmptyString)(apiKey) && !(0, model_auth_markers_js_1.isNonSecretApiKeyMarker)(apiKey)) {
            addFinding(params.collector, {
                code: "PLAINTEXT_FOUND",
                severity: "warn",
                file: params.modelsJsonPath,
                jsonPath: `providers.${providerId}.apiKey`,
                message: "models.json provider apiKey is stored as plaintext.",
                provider: providerId,
            });
        }
        const headers = (0, shared_js_1.isRecord)(providerValue.headers) ? providerValue.headers : undefined;
        if (!headers) {
            continue;
        }
        for (const [headerKey, headerValue] of Object.entries(headers)) {
            const headerPath = `providers.${providerId}.headers.${headerKey}`;
            if ((0, types_secrets_js_1.coerceSecretRef)(headerValue)) {
                addFinding(params.collector, {
                    code: "REF_UNRESOLVED",
                    severity: "error",
                    file: params.modelsJsonPath,
                    jsonPath: headerPath,
                    message: "models.json contains an unresolved SecretRef object for provider headers; regenerate models.json.",
                    provider: providerId,
                });
                continue;
            }
            if (!(0, shared_js_1.isNonEmptyString)(headerValue)) {
                continue;
            }
            if ((0, model_auth_markers_js_1.isSecretRefHeaderValueMarker)(headerValue)) {
                continue;
            }
            if (!isLikelySensitiveModelProviderHeaderName(headerKey)) {
                continue;
            }
            addFinding(params.collector, {
                code: "PLAINTEXT_FOUND",
                severity: "warn",
                file: params.modelsJsonPath,
                jsonPath: headerPath,
                message: "models.json provider header value is stored as plaintext.",
                provider: providerId,
            });
        }
    }
}
async function collectUnresolvedRefFindings(params) {
    const cache = {};
    const refsByProvider = new Map();
    const skippedRefKeys = new Set();
    let refsChecked = 0;
    let skippedExecRefs = 0;
    for (const assignment of params.collector.refAssignments) {
        const providerKey = `${assignment.ref.source}:${assignment.ref.provider}`;
        let refsForProvider = refsByProvider.get(providerKey);
        if (!refsForProvider) {
            refsForProvider = new Map();
            refsByProvider.set(providerKey, refsForProvider);
        }
        refsForProvider.set((0, ref_contract_js_1.secretRefKey)(assignment.ref), assignment.ref);
    }
    const resolvedByRefKey = new Map();
    const errorsByRefKey = new Map();
    for (const refsForProvider of refsByProvider.values()) {
        const refs = [...refsForProvider.values()];
        const selectedRefs = (0, exec_resolution_policy_js_1.selectRefsForExecPolicy)({
            refs,
            allowExec: params.allowExec,
        });
        if (selectedRefs.skippedExecRefs.length > 0) {
            skippedExecRefs += selectedRefs.skippedExecRefs.length;
            for (const ref of selectedRefs.skippedExecRefs) {
                skippedRefKeys.add((0, ref_contract_js_1.secretRefKey)(ref));
                const staticError = (0, exec_resolution_policy_js_1.getSkippedExecRefStaticError)({
                    ref,
                    config: params.config,
                });
                if (staticError) {
                    errorsByRefKey.set((0, ref_contract_js_1.secretRefKey)(ref), new Error(staticError));
                }
            }
        }
        if (selectedRefs.refsToResolve.length === 0) {
            continue;
        }
        refsChecked += selectedRefs.refsToResolve.length;
        const provider = refs[0]?.provider;
        try {
            const resolved = await (0, resolve_js_1.resolveSecretRefValues)(selectedRefs.refsToResolve, {
                config: params.config,
                env: params.env,
                cache,
            });
            for (const [key, value] of resolved.entries()) {
                resolvedByRefKey.set(key, value);
            }
            continue;
        }
        catch (err) {
            if (provider && (0, resolve_js_1.isProviderScopedSecretResolutionError)(err)) {
                for (const ref of selectedRefs.refsToResolve) {
                    errorsByRefKey.set((0, ref_contract_js_1.secretRefKey)(ref), err);
                }
                continue;
            }
            // Fall back to per-ref resolution for provider-specific pinpoint errors.
        }
        const tasks = selectedRefs.refsToResolve.map((ref) => async () => ({
            key: (0, ref_contract_js_1.secretRefKey)(ref),
            resolved: await (0, resolve_js_1.resolveSecretRefValue)(ref, {
                config: params.config,
                env: params.env,
                cache,
            }),
        }));
        const fallback = await (0, run_with_concurrency_js_1.runTasksWithConcurrency)({
            tasks,
            limit: Math.min(REF_RESOLVE_FALLBACK_CONCURRENCY, selectedRefs.refsToResolve.length),
            errorMode: "continue",
            onTaskError: (error, index) => {
                const ref = selectedRefs.refsToResolve[index];
                if (!ref) {
                    return;
                }
                errorsByRefKey.set((0, ref_contract_js_1.secretRefKey)(ref), error);
            },
        });
        for (const result of fallback.results) {
            if (!result) {
                continue;
            }
            resolvedByRefKey.set(result.key, result.resolved);
        }
    }
    for (const assignment of params.collector.refAssignments) {
        const key = (0, ref_contract_js_1.secretRefKey)(assignment.ref);
        if (skippedRefKeys.has(key) && !errorsByRefKey.has(key)) {
            continue;
        }
        const resolveErr = errorsByRefKey.get(key);
        if (resolveErr) {
            addFinding(params.collector, {
                code: "REF_UNRESOLVED",
                severity: "error",
                file: assignment.file,
                jsonPath: assignment.path,
                message: `Failed to resolve ${assignment.ref.source}:${assignment.ref.provider}:${assignment.ref.id} (${(0, errors_js_1.formatErrorMessage)(resolveErr)}).`,
                provider: assignment.provider,
            });
            continue;
        }
        if (!resolvedByRefKey.has(key)) {
            addFinding(params.collector, {
                code: "REF_UNRESOLVED",
                severity: "error",
                file: assignment.file,
                jsonPath: assignment.path,
                message: `Failed to resolve ${assignment.ref.source}:${assignment.ref.provider}:${assignment.ref.id} (resolved value is missing).`,
                provider: assignment.provider,
            });
            continue;
        }
        const resolved = resolvedByRefKey.get(key);
        if (!(0, secret_value_js_1.isExpectedResolvedSecretValue)(resolved, assignment.expected)) {
            addFinding(params.collector, {
                code: "REF_UNRESOLVED",
                severity: "error",
                file: assignment.file,
                jsonPath: assignment.path,
                message: assignment.expected === "string"
                    ? `Failed to resolve ${assignment.ref.source}:${assignment.ref.provider}:${assignment.ref.id} (resolved value is not a non-empty string).`
                    : `Failed to resolve ${assignment.ref.source}:${assignment.ref.provider}:${assignment.ref.id} (resolved value is not a string/object).`,
                provider: assignment.provider,
            });
        }
    }
    return {
        refsChecked,
        skippedExecRefs,
    };
}
function collectShadowingFindings(collector) {
    for (const [provider, paths] of collector.configProviderRefPaths.entries()) {
        const authState = collector.authProviderState.get(provider);
        if (!authState?.hasUsableStaticOrOAuth) {
            continue;
        }
        const modeText = [...authState.modes].join("/");
        for (const configPath of paths) {
            addFinding(collector, {
                code: "REF_SHADOWED",
                severity: "warn",
                file: "openclaw.json",
                jsonPath: configPath,
                message: `Auth profile credentials (${modeText}) take precedence for provider "${provider}", so this config ref may never be used.`,
                provider,
            });
        }
    }
}
function summarizeFindings(findings) {
    return {
        plaintextCount: findings.filter((entry) => entry.code === "PLAINTEXT_FOUND").length,
        unresolvedRefCount: findings.filter((entry) => entry.code === "REF_UNRESOLVED").length,
        shadowedRefCount: findings.filter((entry) => entry.code === "REF_SHADOWED").length,
        legacyResidueCount: findings.filter((entry) => entry.code === "LEGACY_RESIDUE").length,
    };
}
async function runSecretsAudit(params = {}) {
    const env = params.env ?? process.env;
    const allowExec = Boolean(params.allowExec);
    const io = (0, config_io_js_1.createSecretsConfigIO)({ env });
    const snapshot = await io.readConfigFileSnapshot();
    const configPath = (0, utils_js_1.resolveUserPath)(snapshot.path);
    const defaults = snapshot.valid ? snapshot.config.secrets?.defaults : undefined;
    const collector = {
        findings: [],
        refAssignments: [],
        configProviderRefPaths: new Map(),
        authProviderState: new Map(),
        filesScanned: new Set([configPath]),
    };
    const stateDir = (0, config_js_1.resolveStateDir)(env, node_os_1.default.homedir);
    const envPath = node_path_1.default.join((0, utils_js_1.resolveConfigDir)(env, node_os_1.default.homedir), ".env");
    const config = snapshot.valid ? snapshot.config : {};
    let resolution = {
        refsChecked: 0,
        skippedExecRefs: 0,
        resolvabilityComplete: true,
    };
    if (snapshot.valid) {
        collectConfigSecrets({
            config,
            configPath,
            collector,
        });
        for (const authStorePath of (0, storage_scan_js_1.listAuthProfileStorePaths)(config, stateDir)) {
            collectAuthStoreSecrets({
                authStorePath,
                collector,
                defaults,
            });
        }
        for (const modelsJsonPath of (0, storage_scan_js_1.listAgentModelsJsonPaths)(config, stateDir, env)) {
            collectModelsJsonSecrets({
                modelsJsonPath,
                collector,
            });
        }
        const unresolvedRefResult = await collectUnresolvedRefFindings({
            collector,
            config,
            env,
            allowExec,
        });
        resolution = {
            refsChecked: unresolvedRefResult.refsChecked,
            skippedExecRefs: unresolvedRefResult.skippedExecRefs,
            resolvabilityComplete: unresolvedRefResult.skippedExecRefs === 0,
        };
        collectShadowingFindings(collector);
    }
    else {
        addFinding(collector, {
            code: "REF_UNRESOLVED",
            severity: "error",
            file: configPath,
            jsonPath: "<root>",
            message: "Config is invalid; cannot validate secret references reliably.",
        });
    }
    collectEnvPlaintext({
        envPath,
        collector,
    });
    collectAuthJsonResidue({
        stateDir,
        collector,
    });
    const summary = summarizeFindings(collector.findings);
    const status = summary.unresolvedRefCount > 0
        ? "unresolved"
        : collector.findings.length > 0
            ? "findings"
            : "clean";
    return {
        version: 1,
        status,
        resolution,
        filesScanned: [...collector.filesScanned].toSorted(),
        summary,
        findings: collector.findings,
    };
}
function resolveSecretsAuditExitCode(report, check) {
    if (report.summary.unresolvedRefCount > 0) {
        return 2;
    }
    if (check && report.findings.length > 0) {
        return 1;
    }
    return 0;
}
