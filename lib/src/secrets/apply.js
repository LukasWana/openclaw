"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.runSecretsApply = runSecretsApply;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const node_util_1 = require("node:util");
const agent_scope_js_1 = require("../agents/agent-scope.js");
const auth_profiles_js_1 = require("../agents/auth-profiles.js");
const constants_js_1 = require("../agents/auth-profiles/constants.js");
const paths_js_1 = require("../agents/auth-profiles/paths.js");
const persisted_js_1 = require("../agents/auth-profiles/persisted.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const config_js_1 = require("../config/config.js");
const session_key_js_1 = require("../routing/session-key.js");
const utils_js_1 = require("../utils.js");
const auth_profiles_scan_js_1 = require("./auth-profiles-scan.js");
const config_io_js_1 = require("./config-io.js");
const exec_resolution_policy_js_1 = require("./exec-resolution-policy.js");
const path_utils_js_1 = require("./path-utils.js");
const plan_js_1 = require("./plan.js");
const provider_env_vars_js_1 = require("./provider-env-vars.js");
const resolve_js_1 = require("./resolve.js");
const runtime_js_1 = require("./runtime.js");
const secret_value_js_1 = require("./secret-value.js");
const shared_js_1 = require("./shared.js");
const storage_scan_js_1 = require("./storage-scan.js");
function planContainsExecReferences(plan) {
    if (plan.targets.some((target) => target.ref.source === "exec")) {
        return true;
    }
    return Object.values(plan.providerUpserts ?? {}).some((provider) => provider.source === "exec");
}
function resolveTarget(target) {
    const resolved = (0, plan_js_1.resolveValidatedPlanTarget)(target);
    if (!resolved) {
        throw new Error(`Invalid plan target path for ${target.type}: ${target.path}`);
    }
    return resolved;
}
function scrubEnvRaw(raw, migratedValues, allowedEnvKeys) {
    if (migratedValues.size === 0 || allowedEnvKeys.size === 0) {
        return { nextRaw: raw, removed: 0 };
    }
    const lines = raw.split(/\r?\n/);
    const nextLines = [];
    let removed = 0;
    for (const line of lines) {
        const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
        if (!match) {
            nextLines.push(line);
            continue;
        }
        const envKey = match[1] ?? "";
        if (!allowedEnvKeys.has(envKey)) {
            nextLines.push(line);
            continue;
        }
        const parsedValue = (0, storage_scan_js_1.parseEnvAssignmentValue)(match[2] ?? "");
        if (migratedValues.has(parsedValue)) {
            removed += 1;
            continue;
        }
        nextLines.push(line);
    }
    const hadTrailingNewline = raw.endsWith("\n");
    const joined = nextLines.join("\n");
    return {
        nextRaw: hadTrailingNewline || joined.length === 0
            ? `${joined}${joined.endsWith("\n") ? "" : "\n"}`
            : joined,
        removed,
    };
}
function applyProviderPlanMutations(params) {
    var _a;
    const currentProviders = (0, shared_js_1.isRecord)(params.config.secrets?.providers)
        ? structuredClone(params.config.secrets?.providers)
        : {};
    let changed = false;
    for (const providerAlias of params.deletes ?? []) {
        if (!Object.prototype.hasOwnProperty.call(currentProviders, providerAlias)) {
            continue;
        }
        delete currentProviders[providerAlias];
        changed = true;
    }
    for (const [providerAlias, providerConfig] of Object.entries(params.upserts ?? {})) {
        const previous = currentProviders[providerAlias];
        if ((0, node_util_1.isDeepStrictEqual)(previous, providerConfig)) {
            continue;
        }
        currentProviders[providerAlias] = structuredClone(providerConfig);
        changed = true;
    }
    if (!changed) {
        return false;
    }
    (_a = params.config).secrets ?? (_a.secrets = {});
    if (Object.keys(currentProviders).length === 0) {
        if ("providers" in params.config.secrets) {
            delete params.config.secrets.providers;
        }
        return true;
    }
    params.config.secrets.providers = currentProviders;
    return true;
}
async function projectPlanState(params) {
    const io = (0, config_io_js_1.createSecretsConfigIO)({ env: params.env });
    const { snapshot, writeOptions } = await io.readConfigFileSnapshotForWrite();
    if (!snapshot.valid) {
        throw new Error("Cannot apply secrets plan: config is invalid.");
    }
    const options = (0, plan_js_1.normalizeSecretsPlanOptions)(params.plan.options);
    const nextConfig = structuredClone(snapshot.config);
    const stateDir = (0, config_js_1.resolveStateDir)(params.env, node_os_1.default.homedir);
    const changedFiles = new Set();
    const warnings = [];
    const configPath = (0, utils_js_1.resolveUserPath)(snapshot.path);
    const providerConfigChanged = applyProviderPlanMutations({
        config: nextConfig,
        upserts: params.plan.providerUpserts,
        deletes: params.plan.providerDeletes,
    });
    if (providerConfigChanged) {
        changedFiles.add(configPath);
    }
    const targetMutations = applyConfigTargetMutations({
        planTargets: params.plan.targets,
        nextConfig,
        stateDir,
        authStoreByPath: new Map(),
        changedFiles,
    });
    if (targetMutations.configChanged) {
        changedFiles.add(configPath);
    }
    const authStoreByPath = scrubAuthStoresForProviderTargets({
        nextConfig,
        stateDir,
        providerTargets: targetMutations.providerTargets,
        scrubbedValues: targetMutations.scrubbedValues,
        authStoreByPath: targetMutations.authStoreByPath,
        changedFiles,
        warnings,
        enabled: options.scrubAuthProfilesForProviderTargets,
    });
    const authJsonByPath = scrubLegacyAuthJsonStores({
        stateDir,
        changedFiles,
        enabled: options.scrubLegacyAuthJson,
    });
    const envRawByPath = scrubEnvFiles({
        env: params.env,
        scrubbedValues: targetMutations.scrubbedValues,
        changedFiles,
        enabled: options.scrubEnv,
    });
    const checkFullRuntime = params.write ? changedFiles.size > 0 : params.allowExecInDryRun;
    const validation = await validateProjectedSecretsState({
        env: params.env,
        nextConfig,
        resolvedTargets: targetMutations.resolvedTargets,
        authStoreByPath,
        write: params.write,
        allowExecInDryRun: params.allowExecInDryRun,
        checkFullRuntime,
    });
    return {
        nextConfig,
        configPath,
        configWriteOptions: writeOptions,
        authStoreByPath,
        authJsonByPath,
        envRawByPath,
        changedFiles,
        warnings,
        refsChecked: validation.refsChecked,
        skippedExecRefs: validation.skippedExecRefs,
        resolvabilityComplete: validation.resolvabilityComplete,
    };
}
function applyConfigTargetMutations(params) {
    const resolvedTargets = params.planTargets.map((target) => ({
        target,
        resolved: resolveTarget(target),
    }));
    const scrubbedValues = new Set();
    const providerTargets = new Set();
    let configChanged = false;
    for (const { target, resolved } of resolvedTargets) {
        if (resolved.entry.configFile === "auth-profiles.json") {
            const authStoreChanged = applyAuthProfileTargetMutation({
                target,
                resolved,
                nextConfig: params.nextConfig,
                stateDir: params.stateDir,
                authStoreByPath: params.authStoreByPath,
                scrubbedValues,
            });
            if (authStoreChanged) {
                const agentId = (target.agentId ?? "").trim();
                if (!agentId) {
                    throw new Error(`Missing required agentId for auth-profiles target ${target.path}.`);
                }
                params.changedFiles.add(resolveAuthStorePathForAgent({
                    nextConfig: params.nextConfig,
                    stateDir: params.stateDir,
                    agentId,
                }));
            }
            continue;
        }
        const targetPathSegments = resolved.pathSegments;
        const usesSiblingRef = resolved.entry.secretShape === "sibling_ref"; // pragma: allowlist secret
        if (usesSiblingRef) {
            const previous = (0, path_utils_js_1.getPath)(params.nextConfig, targetPathSegments);
            if ((0, shared_js_1.isNonEmptyString)(previous)) {
                scrubbedValues.add(previous.trim());
            }
            const refPathSegments = resolved.refPathSegments;
            if (!refPathSegments) {
                throw new Error(`Missing sibling ref path for target ${target.type}.`);
            }
            const wroteRef = (0, path_utils_js_1.setPathCreateStrict)(params.nextConfig, refPathSegments, target.ref);
            const deletedLegacy = (0, path_utils_js_1.deletePathStrict)(params.nextConfig, targetPathSegments);
            if (wroteRef || deletedLegacy) {
                configChanged = true;
            }
            continue;
        }
        const previous = (0, path_utils_js_1.getPath)(params.nextConfig, targetPathSegments);
        if ((0, shared_js_1.isNonEmptyString)(previous)) {
            scrubbedValues.add(previous.trim());
        }
        const wroteRef = (0, path_utils_js_1.setPathCreateStrict)(params.nextConfig, targetPathSegments, target.ref);
        if (wroteRef) {
            configChanged = true;
        }
        if (resolved.entry.trackProviderShadowing && resolved.providerId) {
            providerTargets.add((0, model_selection_js_1.normalizeProviderId)(resolved.providerId));
        }
    }
    return {
        resolvedTargets,
        scrubbedValues,
        providerTargets,
        configChanged,
        authStoreByPath: params.authStoreByPath,
    };
}
function scrubAuthStoresForProviderTargets(params) {
    if (!params.enabled || params.providerTargets.size === 0) {
        return params.authStoreByPath;
    }
    for (const authStorePath of (0, storage_scan_js_1.listAuthProfileStorePaths)(params.nextConfig, params.stateDir)) {
        const existing = params.authStoreByPath.get(authStorePath);
        const parsed = existing ?? (0, storage_scan_js_1.readJsonObjectIfExists)(authStorePath).value;
        if (!parsed || !(0, shared_js_1.isRecord)(parsed.profiles)) {
            continue;
        }
        const nextStore = structuredClone(parsed);
        const profiles = nextStore.profiles;
        if (!(0, shared_js_1.isRecord)(profiles)) {
            continue;
        }
        let mutated = false;
        for (const profile of (0, auth_profiles_scan_js_1.iterateAuthProfileCredentials)(profiles)) {
            const provider = (0, model_selection_js_1.normalizeProviderId)(profile.provider);
            if (!params.providerTargets.has(provider)) {
                continue;
            }
            if (profile.kind === "api_key" || profile.kind === "token") {
                if ((0, shared_js_1.isNonEmptyString)(profile.value)) {
                    params.scrubbedValues.add(profile.value.trim());
                }
                if (profile.valueField in profile.profile) {
                    delete profile.profile[profile.valueField];
                    mutated = true;
                }
                if (profile.refField in profile.profile) {
                    delete profile.profile[profile.refField];
                    mutated = true;
                }
                continue;
            }
            if (profile.kind === "oauth" && (profile.hasAccess || profile.hasRefresh)) {
                params.warnings.push(`Provider "${provider}" has OAuth credentials in ${authStorePath}; those still take precedence and are out of scope for static SecretRef migration.`);
            }
        }
        if (mutated) {
            params.authStoreByPath.set(authStorePath, nextStore);
            params.changedFiles.add(authStorePath);
        }
    }
    return params.authStoreByPath;
}
function ensureMutableAuthStore(store) {
    const next = store ? structuredClone(store) : {};
    const profiles = (0, shared_js_1.isRecord)(next.profiles) ? next.profiles : {};
    if (typeof next.version !== "number" || !Number.isFinite(next.version)) {
        next.version = constants_js_1.AUTH_STORE_VERSION;
    }
    return { ...next, profiles };
}
function resolveAuthStoreForTarget(params) {
    const agentId = (params.target.agentId ?? "").trim();
    if (!agentId) {
        throw new Error(`Missing required agentId for auth-profiles target ${params.target.path}.`);
    }
    const authStorePath = resolveAuthStorePathForAgent({
        nextConfig: params.nextConfig,
        stateDir: params.stateDir,
        agentId,
    });
    const existing = params.authStoreByPath.get(authStorePath);
    const loaded = existing ?? (0, storage_scan_js_1.readJsonObjectIfExists)(authStorePath).value;
    const store = ensureMutableAuthStore((0, shared_js_1.isRecord)(loaded) ? loaded : undefined);
    params.authStoreByPath.set(authStorePath, store);
    return { path: authStorePath, store };
}
function resolveAuthStorePathForAgent(params) {
    const normalizedAgentId = (0, session_key_js_1.normalizeAgentId)(params.agentId);
    const configuredAgentDir = (0, agent_scope_js_1.resolveAgentConfig)(params.nextConfig, normalizedAgentId)?.agentDir?.trim();
    if (configuredAgentDir) {
        return (0, utils_js_1.resolveUserPath)((0, paths_js_1.resolveAuthStorePath)(configuredAgentDir));
    }
    return node_path_1.default.join((0, utils_js_1.resolveUserPath)(params.stateDir), "agents", normalizedAgentId, "agent", "auth-profiles.json");
}
function ensureAuthProfileContainer(params) {
    let changed = false;
    const profilePathSegments = params.resolved.pathSegments.slice(0, 2);
    const profileId = profilePathSegments[1];
    if (!profileId) {
        throw new Error(`Invalid auth profile target path: ${params.target.path}`);
    }
    const current = (0, path_utils_js_1.getPath)(params.store, profilePathSegments);
    const expectedType = params.resolved.entry.authProfileType;
    if ((0, shared_js_1.isRecord)(current)) {
        if (expectedType && typeof current.type === "string" && current.type !== expectedType) {
            throw new Error(`Auth profile "${profileId}" type mismatch for ${params.target.path}: expected "${expectedType}", got "${current.type}".`);
        }
        if (!(0, shared_js_1.isNonEmptyString)(current.provider) &&
            (0, shared_js_1.isNonEmptyString)(params.target.authProfileProvider)) {
            const wroteProvider = (0, path_utils_js_1.setPathCreateStrict)(params.store, [...profilePathSegments, "provider"], params.target.authProfileProvider);
            changed = changed || wroteProvider;
        }
        return changed;
    }
    if (!expectedType) {
        throw new Error(`Auth profile target ${params.target.path} is missing auth profile type metadata.`);
    }
    const provider = (params.target.authProfileProvider ?? "").trim();
    if (!provider) {
        throw new Error(`Cannot create auth profile "${profileId}" for ${params.target.path} without authProfileProvider.`);
    }
    const wroteProfile = (0, path_utils_js_1.setPathCreateStrict)(params.store, profilePathSegments, {
        type: expectedType,
        provider,
    });
    changed = changed || wroteProfile;
    return changed;
}
function applyAuthProfileTargetMutation(params) {
    if (params.resolved.entry.configFile !== "auth-profiles.json") {
        return false;
    }
    const { store } = resolveAuthStoreForTarget({
        target: params.target,
        nextConfig: params.nextConfig,
        stateDir: params.stateDir,
        authStoreByPath: params.authStoreByPath,
    });
    let changed = ensureAuthProfileContainer({
        target: params.target,
        resolved: params.resolved,
        store,
    });
    const targetPathSegments = params.resolved.pathSegments;
    const usesSiblingRef = params.resolved.entry.secretShape === "sibling_ref"; // pragma: allowlist secret
    if (usesSiblingRef) {
        const previous = (0, path_utils_js_1.getPath)(store, targetPathSegments);
        if ((0, shared_js_1.isNonEmptyString)(previous)) {
            params.scrubbedValues.add(previous.trim());
        }
        const refPathSegments = params.resolved.refPathSegments;
        if (!refPathSegments) {
            throw new Error(`Missing sibling ref path for auth-profiles target ${params.target.path}.`);
        }
        const wroteRef = (0, path_utils_js_1.setPathCreateStrict)(store, refPathSegments, params.target.ref);
        const deletedPlaintext = (0, path_utils_js_1.deletePathStrict)(store, targetPathSegments);
        changed = changed || wroteRef || deletedPlaintext;
        return changed;
    }
    const previous = (0, path_utils_js_1.getPath)(store, targetPathSegments);
    if ((0, shared_js_1.isNonEmptyString)(previous)) {
        params.scrubbedValues.add(previous.trim());
    }
    const wroteRef = (0, path_utils_js_1.setPathCreateStrict)(store, targetPathSegments, params.target.ref);
    changed = changed || wroteRef;
    return changed;
}
function scrubLegacyAuthJsonStores(params) {
    const authJsonByPath = new Map();
    if (!params.enabled) {
        return authJsonByPath;
    }
    for (const authJsonPath of (0, storage_scan_js_1.listLegacyAuthJsonPaths)(params.stateDir)) {
        const parsedResult = (0, storage_scan_js_1.readJsonObjectIfExists)(authJsonPath);
        const parsed = parsedResult.value;
        if (!parsed) {
            continue;
        }
        let mutated = false;
        const nextParsed = structuredClone(parsed);
        for (const [providerId, value] of Object.entries(nextParsed)) {
            if (!(0, shared_js_1.isRecord)(value)) {
                continue;
            }
            if (value.type === "api_key" && (0, shared_js_1.isNonEmptyString)(value.key)) {
                delete nextParsed[providerId];
                mutated = true;
            }
        }
        if (mutated) {
            authJsonByPath.set(authJsonPath, nextParsed);
            params.changedFiles.add(authJsonPath);
        }
    }
    return authJsonByPath;
}
function scrubEnvFiles(params) {
    const envRawByPath = new Map();
    if (!params.enabled || params.scrubbedValues.size === 0) {
        return envRawByPath;
    }
    const envPath = node_path_1.default.join((0, utils_js_1.resolveConfigDir)(params.env, node_os_1.default.homedir), ".env");
    if (!node_fs_1.default.existsSync(envPath)) {
        return envRawByPath;
    }
    const current = node_fs_1.default.readFileSync(envPath, "utf8");
    const scrubbed = scrubEnvRaw(current, params.scrubbedValues, new Set((0, provider_env_vars_js_1.listKnownSecretEnvVarNames)()));
    if (scrubbed.removed > 0 && scrubbed.nextRaw !== current) {
        envRawByPath.set(envPath, scrubbed.nextRaw);
        params.changedFiles.add(envPath);
    }
    return envRawByPath;
}
async function validateProjectedSecretsState(params) {
    const cache = {};
    let refsChecked = 0;
    let skippedExecRefs = 0;
    for (const { target, resolved: resolvedTarget } of params.resolvedTargets) {
        if (!params.write && target.ref.source === "exec" && !params.allowExecInDryRun) {
            skippedExecRefs += 1;
            const staticError = (0, exec_resolution_policy_js_1.getSkippedExecRefStaticError)({
                ref: target.ref,
                config: params.nextConfig,
            });
            if (staticError) {
                throw new Error(staticError);
            }
            continue;
        }
        const resolved = await (0, resolve_js_1.resolveSecretRefValue)(target.ref, {
            config: params.nextConfig,
            env: params.env,
            cache,
        });
        refsChecked += 1;
        (0, secret_value_js_1.assertExpectedResolvedSecretValue)({
            value: resolved,
            expected: resolvedTarget.entry.expectedResolvedValue,
            errorMessage: resolvedTarget.entry.expectedResolvedValue === "string"
                ? `Ref ${target.ref.source}:${target.ref.provider}:${target.ref.id} is not a non-empty string.`
                : `Ref ${target.ref.source}:${target.ref.provider}:${target.ref.id} is not string/object.`,
        });
    }
    const authStoreLookup = new Map();
    for (const [authStorePath, store] of params.authStoreByPath.entries()) {
        authStoreLookup.set((0, utils_js_1.resolveUserPath)(authStorePath), store);
    }
    if (params.checkFullRuntime) {
        await (0, runtime_js_1.prepareSecretsRuntimeSnapshot)({
            config: params.nextConfig,
            env: params.env,
            // Dry-run preflight only needs auth-store materialization when this plan
            // actually touches auth-profile state. Write mode keeps the stricter
            // whole-runtime check.
            includeAuthStoreRefs: params.write || params.authStoreByPath.size > 0,
            loadAuthStore: (agentDir) => {
                const storePath = (0, utils_js_1.resolveUserPath)((0, paths_js_1.resolveAuthStorePath)(agentDir));
                const override = authStoreLookup.get(storePath);
                if (override) {
                    return ((0, persisted_js_1.coercePersistedAuthProfileStore)(structuredClone(override)) ?? {
                        version: constants_js_1.AUTH_STORE_VERSION,
                        profiles: {},
                    });
                }
                return (0, auth_profiles_js_1.loadAuthProfileStoreForSecretsRuntime)(agentDir);
            },
        });
    }
    return {
        refsChecked,
        skippedExecRefs,
        // Dry-run without exec consent intentionally skips full runtime preflight.
        resolvabilityComplete: params.write || params.allowExecInDryRun || skippedExecRefs === 0,
    };
}
function captureFileSnapshot(pathname) {
    if (!node_fs_1.default.existsSync(pathname)) {
        return { existed: false, content: "", mode: 0o600 };
    }
    const stat = node_fs_1.default.statSync(pathname);
    return {
        existed: true,
        content: node_fs_1.default.readFileSync(pathname, "utf8"),
        mode: stat.mode & 0o777,
    };
}
function restoreFileSnapshot(pathname, snapshot) {
    if (!snapshot.existed) {
        if (node_fs_1.default.existsSync(pathname)) {
            node_fs_1.default.rmSync(pathname, { force: true });
        }
        return;
    }
    (0, shared_js_1.writeTextFileAtomic)(pathname, snapshot.content, snapshot.mode || 0o600);
}
function toJsonWrite(pathname, value) {
    return {
        path: pathname,
        content: `${JSON.stringify(value, null, 2)}\n`,
        mode: 0o600,
    };
}
async function runSecretsApply(params) {
    const env = params.env ?? process.env;
    const write = params.write === true;
    const allowExec = Boolean(params.allowExec);
    if (write && planContainsExecReferences(params.plan) && !allowExec) {
        throw new Error("Plan contains exec SecretRefs/providers. Re-run with --allow-exec.");
    }
    const allowExecInDryRun = write ? true : allowExec;
    const projected = await projectPlanState({
        plan: params.plan,
        env,
        write,
        allowExecInDryRun,
    });
    const changedFiles = [...projected.changedFiles].toSorted();
    if (!write) {
        return {
            mode: "dry-run",
            changed: changedFiles.length > 0,
            changedFiles,
            checks: {
                resolvability: true,
                resolvabilityComplete: projected.resolvabilityComplete,
            },
            refsChecked: projected.refsChecked,
            skippedExecRefs: projected.skippedExecRefs,
            warningCount: projected.warnings.length,
            warnings: projected.warnings,
        };
    }
    if (changedFiles.length === 0) {
        return {
            mode: "write",
            changed: false,
            changedFiles: [],
            checks: {
                resolvability: true,
                resolvabilityComplete: true,
            },
            refsChecked: projected.refsChecked,
            skippedExecRefs: 0,
            warningCount: projected.warnings.length,
            warnings: projected.warnings,
        };
    }
    const io = (0, config_io_js_1.createSecretsConfigIO)({ env });
    const snapshots = new Map();
    const capture = (pathname) => {
        if (!snapshots.has(pathname)) {
            snapshots.set(pathname, captureFileSnapshot(pathname));
        }
    };
    capture(projected.configPath);
    const writes = [];
    for (const [pathname, value] of projected.authStoreByPath.entries()) {
        capture(pathname);
        writes.push(toJsonWrite(pathname, value));
    }
    for (const [pathname, value] of projected.authJsonByPath.entries()) {
        capture(pathname);
        writes.push(toJsonWrite(pathname, value));
    }
    for (const [pathname, raw] of projected.envRawByPath.entries()) {
        capture(pathname);
        writes.push({
            path: pathname,
            content: raw,
            mode: 0o600,
        });
    }
    try {
        await io.writeConfigFile(projected.nextConfig, projected.configWriteOptions);
        for (const write of writes) {
            (0, shared_js_1.writeTextFileAtomic)(write.path, write.content, write.mode);
        }
    }
    catch (err) {
        for (const [pathname, snapshot] of snapshots.entries()) {
            try {
                restoreFileSnapshot(pathname, snapshot);
            }
            catch {
                // Best effort only; preserve original error.
            }
        }
        throw new Error(`Secrets apply failed: ${String(err)}`, { cause: err });
    }
    return {
        mode: "write",
        changed: changedFiles.length > 0,
        changedFiles,
        checks: {
            resolvability: true,
            resolvabilityComplete: true,
        },
        refsChecked: projected.refsChecked,
        skippedExecRefs: 0,
        warningCount: projected.warnings.length,
        warnings: projected.warnings,
    };
}
exports.__testing = {
    async projectConfigForTest(params) {
        const projected = await projectPlanState({
            plan: params.plan,
            env: params.env ?? process.env,
            write: false,
            allowExecInDryRun: false,
        });
        return projected.nextConfig;
    },
};
