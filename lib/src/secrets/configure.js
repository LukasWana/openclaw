"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runSecretsConfigureInteractive = runSecretsConfigureInteractive;
const node_path_1 = __importDefault(require("node:path"));
const node_util_1 = require("node:util");
const prompts_1 = require("@clack/prompts");
const agent_scope_js_1 = require("../agents/agent-scope.js");
const constants_js_1 = require("../agents/auth-profiles/constants.js");
const persisted_js_1 = require("../agents/auth-profiles/persisted.js");
const exec_safety_js_1 = require("../infra/exec-safety.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const apply_js_1 = require("./apply.js");
const config_io_js_1 = require("./config-io.js");
const configure_plan_js_1 = require("./configure-plan.js");
const exec_resolution_policy_js_1 = require("./exec-resolution-policy.js");
const provider_env_vars_js_1 = require("./provider-env-vars.js");
const ref_contract_js_1 = require("./ref-contract.js");
const resolve_js_1 = require("./resolve.js");
const secret_value_js_1 = require("./secret-value.js");
const shared_js_1 = require("./shared.js");
const ENV_NAME_PATTERN = /^[A-Z][A-Z0-9_]{0,127}$/;
const WINDOWS_ABS_PATH_PATTERN = /^[A-Za-z]:[\\/]/;
const WINDOWS_UNC_PATH_PATTERN = /^\\\\[^\\]+\\[^\\]+/;
function isAbsolutePathValue(value) {
    return (node_path_1.default.isAbsolute(value) ||
        WINDOWS_ABS_PATH_PATTERN.test(value) ||
        WINDOWS_UNC_PATH_PATTERN.test(value));
}
function parseCsv(value) {
    return value
        .split(",")
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0);
}
function parseOptionalPositiveInt(value, max) {
    const trimmed = value.trim();
    if (!trimmed) {
        return undefined;
    }
    if (!/^\d+$/.test(trimmed)) {
        return undefined;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > max) {
        return undefined;
    }
    return parsed;
}
function getSecretProviders(config) {
    if (!(0, shared_js_1.isRecord)(config.secrets?.providers)) {
        return {};
    }
    return config.secrets.providers;
}
function setSecretProvider(config, providerAlias, providerConfig) {
    config.secrets ?? (config.secrets = {});
    if (!(0, shared_js_1.isRecord)(config.secrets.providers)) {
        config.secrets.providers = {};
    }
    config.secrets.providers[providerAlias] = providerConfig;
}
function removeSecretProvider(config, providerAlias) {
    if (!(0, shared_js_1.isRecord)(config.secrets?.providers)) {
        return false;
    }
    const providers = config.secrets.providers;
    if (!Object.prototype.hasOwnProperty.call(providers, providerAlias)) {
        return false;
    }
    delete providers[providerAlias];
    if (Object.keys(providers).length === 0) {
        delete config.secrets?.providers;
    }
    if ((0, shared_js_1.isRecord)(config.secrets?.defaults)) {
        const defaults = config.secrets.defaults;
        if (defaults?.env === providerAlias) {
            delete defaults.env;
        }
        if (defaults?.file === providerAlias) {
            delete defaults.file;
        }
        if (defaults?.exec === providerAlias) {
            delete defaults.exec;
        }
        if (defaults &&
            defaults.env === undefined &&
            defaults.file === undefined &&
            defaults.exec === undefined) {
            delete config.secrets?.defaults;
        }
    }
    return true;
}
function providerHint(provider) {
    if (provider.source === "env") {
        return provider.allowlist?.length ? `env (${provider.allowlist.length} allowlisted)` : "env";
    }
    if (provider.source === "file") {
        return `file (${provider.mode ?? "json"})`;
    }
    return `exec (${provider.jsonOnly === false ? "json+text" : "json"})`;
}
function toSourceChoices(config) {
    const hasSource = (source) => Object.values(config.secrets?.providers ?? {}).some((provider) => provider?.source === source);
    const choices = [
        {
            value: "env",
            label: "env",
        },
    ];
    if (hasSource("file")) {
        choices.push({ value: "file", label: "file" });
    }
    if (hasSource("exec")) {
        choices.push({ value: "exec", label: "exec" });
    }
    return choices;
}
function assertNoCancel(value, message) {
    if (typeof value === "symbol") {
        throw new Error(message);
    }
    return value;
}
const AUTH_PROFILE_ID_PATTERN = /^[A-Za-z0-9:_-]{1,128}$/;
function validateEnvNameCsv(value) {
    const entries = parseCsv(value);
    for (const entry of entries) {
        if (!ENV_NAME_PATTERN.test(entry)) {
            return `Invalid env name: ${entry}`;
        }
    }
    return undefined;
}
async function promptEnvNameCsv(params) {
    const raw = assertNoCancel(await (0, prompts_1.text)({
        message: params.message,
        initialValue: params.initialValue,
        validate: (value) => validateEnvNameCsv(value ?? ""),
    }), "Secrets configure cancelled.");
    return parseCsv(raw ?? "");
}
async function promptOptionalPositiveInt(params) {
    const raw = assertNoCancel(await (0, prompts_1.text)({
        message: params.message,
        initialValue: params.initialValue === undefined ? "" : String(params.initialValue),
        validate: (value) => {
            const trimmed = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(value) ?? "";
            if (!trimmed) {
                return undefined;
            }
            const parsed = parseOptionalPositiveInt(trimmed, params.max);
            if (parsed === undefined) {
                return `Must be an integer between 1 and ${params.max}`;
            }
            return undefined;
        },
    }), "Secrets configure cancelled.");
    const parsed = parseOptionalPositiveInt((0, string_coerce_js_1.normalizeStringifiedOptionalString)(raw) ?? "", params.max);
    return parsed;
}
function configureCandidateKey(candidate) {
    if (candidate.configFile === "auth-profiles.json") {
        return `auth-profiles:${(0, string_coerce_js_1.normalizeOptionalString)(candidate.agentId) ?? ""}:${candidate.path}`;
    }
    return `openclaw:${candidate.path}`;
}
function hasSourceChoice(sourceChoices, source) {
    return sourceChoices.some((entry) => entry.value === source);
}
function resolveCandidateProviderHint(candidate) {
    return ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(candidate.authProfileProvider) ??
        (0, string_coerce_js_1.normalizeOptionalLowercaseString)(candidate.providerId));
}
function resolveSuggestedEnvSecretId(candidate) {
    const hintedProvider = resolveCandidateProviderHint(candidate);
    if (!hintedProvider) {
        return undefined;
    }
    const envCandidates = (0, provider_env_vars_js_1.getProviderEnvVars)(hintedProvider);
    if (!Array.isArray(envCandidates) || envCandidates.length === 0) {
        return undefined;
    }
    return envCandidates[0];
}
function resolveConfigureAgentId(config, explicitAgentId) {
    const knownAgentIds = new Set((0, agent_scope_js_1.listAgentIds)(config));
    if (!explicitAgentId) {
        return (0, agent_scope_js_1.resolveDefaultAgentId)(config);
    }
    const normalized = (0, session_key_js_1.normalizeAgentId)(explicitAgentId);
    if (knownAgentIds.has(normalized)) {
        return normalized;
    }
    const known = [...knownAgentIds].toSorted().join(", ");
    throw new Error(`Unknown agent id "${explicitAgentId}". Known agents: ${known || "none configured"}.`);
}
function loadAuthProfileStoreForConfigure(params) {
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(params.config, params.agentId);
    return ((0, persisted_js_1.loadPersistedAuthProfileStore)(agentDir) ?? {
        version: constants_js_1.AUTH_STORE_VERSION,
        profiles: {},
    });
}
async function promptNewAuthProfileCandidate(agentId) {
    const profileId = assertNoCancel(await (0, prompts_1.text)({
        message: "Auth profile id",
        validate: (value) => {
            const trimmed = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(value) ?? "";
            if (!trimmed) {
                return "Required";
            }
            if (!AUTH_PROFILE_ID_PATTERN.test(trimmed)) {
                return 'Use letters/numbers/":"/"_"/"-" only.';
            }
            return undefined;
        },
    }), "Secrets configure cancelled.");
    const credentialType = assertNoCancel(await (0, prompts_1.select)({
        message: "Auth profile credential type",
        options: [
            { value: "api_key", label: "api_key (key/keyRef)" },
            { value: "token", label: "token (token/tokenRef)" },
        ],
    }), "Secrets configure cancelled.");
    const provider = assertNoCancel(await (0, prompts_1.text)({
        message: "Provider id",
        validate: (value) => ((0, string_coerce_js_1.normalizeStringifiedOptionalString)(value) ? undefined : "Required"),
    }), "Secrets configure cancelled.");
    const profileIdTrimmed = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(profileId) ?? "";
    const providerTrimmed = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(provider) ?? "";
    if (credentialType === "token") {
        return {
            type: "auth-profiles.token.token",
            path: `profiles.${profileIdTrimmed}.token`,
            pathSegments: ["profiles", profileIdTrimmed, "token"],
            label: `profiles.${profileIdTrimmed}.token (auth profile, agent ${agentId})`,
            configFile: "auth-profiles.json",
            agentId,
            authProfileProvider: providerTrimmed,
            expectedResolvedValue: "string",
        };
    }
    return {
        type: "auth-profiles.api_key.key",
        path: `profiles.${profileIdTrimmed}.key`,
        pathSegments: ["profiles", profileIdTrimmed, "key"],
        label: `profiles.${profileIdTrimmed}.key (auth profile, agent ${agentId})`,
        configFile: "auth-profiles.json",
        agentId,
        authProfileProvider: providerTrimmed,
        expectedResolvedValue: "string",
    };
}
async function promptProviderAlias(params) {
    const alias = assertNoCancel(await (0, prompts_1.text)({
        message: "Provider alias",
        initialValue: "default",
        validate: (value) => {
            const trimmed = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(value) ?? "";
            if (!trimmed) {
                return "Required";
            }
            if (!(0, ref_contract_js_1.isValidSecretProviderAlias)(trimmed)) {
                return "Must match /^[a-z][a-z0-9_-]{0,63}$/";
            }
            if (params.existingAliases.has(trimmed)) {
                return "Alias already exists";
            }
            return undefined;
        },
    }), "Secrets configure cancelled.");
    return (0, string_coerce_js_1.normalizeStringifiedOptionalString)(alias) ?? "";
}
async function promptProviderSource(initial) {
    const source = assertNoCancel(await (0, prompts_1.select)({
        message: "Provider source",
        options: [
            { value: "env", label: "env" },
            { value: "file", label: "file" },
            { value: "exec", label: "exec" },
        ],
        initialValue: initial,
    }), "Secrets configure cancelled.");
    return source;
}
async function promptEnvProvider(base) {
    const allowlist = await promptEnvNameCsv({
        message: "Env allowlist (comma-separated, blank for unrestricted)",
        initialValue: base?.allowlist?.join(",") ?? "",
    });
    return {
        source: "env",
        ...(allowlist.length > 0 ? { allowlist } : {}),
    };
}
async function promptFileProvider(base) {
    const filePath = assertNoCancel(await (0, prompts_1.text)({
        message: "File path (absolute)",
        initialValue: base?.path ?? "",
        validate: (value) => {
            const trimmed = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(value) ?? "";
            if (!trimmed) {
                return "Required";
            }
            if (!isAbsolutePathValue(trimmed)) {
                return "Must be an absolute path";
            }
            return undefined;
        },
    }), "Secrets configure cancelled.");
    const mode = assertNoCancel(await (0, prompts_1.select)({
        message: "File mode",
        options: [
            { value: "json", label: "json" },
            { value: "singleValue", label: "singleValue" },
        ],
        initialValue: base?.mode ?? "json",
    }), "Secrets configure cancelled.");
    const timeoutMs = await promptOptionalPositiveInt({
        message: "Timeout ms (blank for default)",
        initialValue: base?.timeoutMs,
        max: 120000,
    });
    const maxBytes = await promptOptionalPositiveInt({
        message: "Max bytes (blank for default)",
        initialValue: base?.maxBytes,
        max: 20 * 1024 * 1024,
    });
    return {
        source: "file",
        path: (0, string_coerce_js_1.normalizeStringifiedOptionalString)(filePath) ?? "",
        mode,
        ...(timeoutMs ? { timeoutMs } : {}),
        ...(maxBytes ? { maxBytes } : {}),
    };
}
async function parseArgsInput(rawValue) {
    const trimmed = rawValue.trim();
    if (!trimmed) {
        return undefined;
    }
    const parsed = JSON.parse(trimmed);
    if (!Array.isArray(parsed) || !parsed.every((entry) => typeof entry === "string")) {
        throw new Error("args must be a JSON array of strings");
    }
    return parsed;
}
async function promptExecProvider(base) {
    const command = assertNoCancel(await (0, prompts_1.text)({
        message: "Command path (absolute)",
        initialValue: base?.command ?? "",
        validate: (value) => {
            const trimmed = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(value) ?? "";
            if (!trimmed) {
                return "Required";
            }
            if (!isAbsolutePathValue(trimmed)) {
                return "Must be an absolute path";
            }
            if (!(0, exec_safety_js_1.isSafeExecutableValue)(trimmed)) {
                return "Command value is not allowed";
            }
            return undefined;
        },
    }), "Secrets configure cancelled.");
    const argsRaw = assertNoCancel(await (0, prompts_1.text)({
        message: "Args JSON array (blank for none)",
        initialValue: JSON.stringify(base?.args ?? []),
        validate: (value) => {
            const trimmed = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(value) ?? "";
            if (!trimmed) {
                return undefined;
            }
            try {
                const parsed = JSON.parse(trimmed);
                if (!Array.isArray(parsed) || !parsed.every((entry) => typeof entry === "string")) {
                    return "Must be a JSON array of strings";
                }
                return undefined;
            }
            catch {
                return "Must be valid JSON";
            }
        },
    }), "Secrets configure cancelled.");
    const timeoutMs = await promptOptionalPositiveInt({
        message: "Timeout ms (blank for default)",
        initialValue: base?.timeoutMs,
        max: 120000,
    });
    const noOutputTimeoutMs = await promptOptionalPositiveInt({
        message: "No-output timeout ms (blank for default)",
        initialValue: base?.noOutputTimeoutMs,
        max: 120000,
    });
    const maxOutputBytes = await promptOptionalPositiveInt({
        message: "Max output bytes (blank for default)",
        initialValue: base?.maxOutputBytes,
        max: 20 * 1024 * 1024,
    });
    const jsonOnly = assertNoCancel(await (0, prompts_1.confirm)({
        message: "Require JSON-only response?",
        initialValue: base?.jsonOnly ?? true,
    }), "Secrets configure cancelled.");
    const passEnv = await promptEnvNameCsv({
        message: "Pass-through env vars (comma-separated, blank for none)",
        initialValue: base?.passEnv?.join(",") ?? "",
    });
    const trustedDirsRaw = assertNoCancel(await (0, prompts_1.text)({
        message: "Trusted dirs (comma-separated absolute paths, blank for none)",
        initialValue: base?.trustedDirs?.join(",") ?? "",
        validate: (value) => {
            const entries = parseCsv(value ?? "");
            for (const entry of entries) {
                if (!isAbsolutePathValue(entry)) {
                    return `Trusted dir must be absolute: ${entry}`;
                }
            }
            return undefined;
        },
    }), "Secrets configure cancelled.");
    const allowInsecurePath = assertNoCancel(await (0, prompts_1.confirm)({
        message: "Allow insecure command path checks?",
        initialValue: base?.allowInsecurePath ?? false,
    }), "Secrets configure cancelled.");
    const allowSymlinkCommand = assertNoCancel(await (0, prompts_1.confirm)({
        message: "Allow symlink command path?",
        initialValue: base?.allowSymlinkCommand ?? false,
    }), "Secrets configure cancelled.");
    const args = await parseArgsInput((0, string_coerce_js_1.normalizeStringifiedOptionalString)(argsRaw) ?? "");
    const trustedDirs = parseCsv(trustedDirsRaw ?? "");
    return {
        source: "exec",
        command: (0, string_coerce_js_1.normalizeStringifiedOptionalString)(command) ?? "",
        ...(args && args.length > 0 ? { args } : {}),
        ...(timeoutMs ? { timeoutMs } : {}),
        ...(noOutputTimeoutMs ? { noOutputTimeoutMs } : {}),
        ...(maxOutputBytes ? { maxOutputBytes } : {}),
        ...(jsonOnly ? { jsonOnly } : { jsonOnly: false }),
        ...(passEnv.length > 0 ? { passEnv } : {}),
        ...(trustedDirs.length > 0 ? { trustedDirs } : {}),
        ...(allowInsecurePath ? { allowInsecurePath: true } : {}),
        ...(allowSymlinkCommand ? { allowSymlinkCommand: true } : {}),
        ...((0, shared_js_1.isRecord)(base?.env) ? { env: base.env } : {}),
    };
}
async function promptProviderConfig(source, current) {
    if (source === "env") {
        return await promptEnvProvider(current?.source === "env" ? current : undefined);
    }
    if (source === "file") {
        return await promptFileProvider(current?.source === "file" ? current : undefined);
    }
    return await promptExecProvider(current?.source === "exec" ? current : undefined);
}
async function configureProvidersInteractive(config) {
    while (true) {
        const providers = getSecretProviders(config);
        const providerEntries = Object.entries(providers).toSorted(([left], [right]) => left.localeCompare(right));
        const actionOptions = [
            {
                value: "add",
                label: "Add provider",
                hint: "Define a new env/file/exec provider",
            },
        ];
        if (providerEntries.length > 0) {
            actionOptions.push({
                value: "edit",
                label: "Edit provider",
                hint: "Update an existing provider",
            });
            actionOptions.push({
                value: "remove",
                label: "Remove provider",
                hint: "Delete a provider alias",
            });
        }
        actionOptions.push({
            value: "continue",
            label: "Continue",
            hint: "Move to credential mapping",
        });
        const action = assertNoCancel(await (0, prompts_1.select)({
            message: providerEntries.length > 0
                ? "Configure secret providers"
                : "Configure secret providers (only env refs are available until file/exec providers are added)",
            options: actionOptions,
        }), "Secrets configure cancelled.");
        if (action === "continue") {
            return;
        }
        if (action === "add") {
            const source = await promptProviderSource();
            const alias = await promptProviderAlias({
                existingAliases: new Set(providerEntries.map(([providerAlias]) => providerAlias)),
            });
            const providerConfig = await promptProviderConfig(source);
            setSecretProvider(config, alias, providerConfig);
            continue;
        }
        if (action === "edit") {
            const alias = assertNoCancel(await (0, prompts_1.select)({
                message: "Select provider to edit",
                options: providerEntries.map(([providerAlias, providerConfig]) => ({
                    value: providerAlias,
                    label: providerAlias,
                    hint: providerHint(providerConfig),
                })),
            }), "Secrets configure cancelled.");
            const current = providers[alias];
            if (!current) {
                continue;
            }
            const source = await promptProviderSource(current.source);
            const nextProviderConfig = await promptProviderConfig(source, current);
            if (!(0, node_util_1.isDeepStrictEqual)(current, nextProviderConfig)) {
                setSecretProvider(config, alias, nextProviderConfig);
            }
            continue;
        }
        if (action === "remove") {
            const alias = assertNoCancel(await (0, prompts_1.select)({
                message: "Select provider to remove",
                options: providerEntries.map(([providerAlias, providerConfig]) => ({
                    value: providerAlias,
                    label: providerAlias,
                    hint: providerHint(providerConfig),
                })),
            }), "Secrets configure cancelled.");
            const shouldRemove = assertNoCancel(await (0, prompts_1.confirm)({
                message: `Remove provider "${alias}"?`,
                initialValue: false,
            }), "Secrets configure cancelled.");
            if (shouldRemove) {
                removeSecretProvider(config, alias);
            }
        }
    }
}
async function runSecretsConfigureInteractive(params = {}) {
    if (!process.stdin.isTTY) {
        throw new Error("secrets configure requires an interactive TTY.");
    }
    if (params.providersOnly && params.skipProviderSetup) {
        throw new Error("Cannot combine --providers-only with --skip-provider-setup.");
    }
    const env = params.env ?? process.env;
    const allowExecInPreflight = Boolean(params.allowExecInPreflight);
    const io = (0, config_io_js_1.createSecretsConfigIO)({ env });
    const { snapshot } = await io.readConfigFileSnapshotForWrite();
    if (!snapshot.valid) {
        throw new Error("Cannot run interactive secrets configure because config is invalid.");
    }
    const stagedConfig = structuredClone(snapshot.config);
    if (!params.skipProviderSetup) {
        await configureProvidersInteractive(stagedConfig);
    }
    const providerChanges = (0, configure_plan_js_1.collectConfigureProviderChanges)({
        original: snapshot.config,
        next: stagedConfig,
    });
    const selectedByPath = new Map();
    if (!params.providersOnly) {
        const configureAgentId = resolveConfigureAgentId(snapshot.config, params.agentId);
        const authStore = loadAuthProfileStoreForConfigure({
            config: snapshot.config,
            agentId: configureAgentId,
        });
        const candidates = (0, configure_plan_js_1.buildConfigureCandidatesForScope)({
            config: stagedConfig,
            authoredOpenClawConfig: snapshot.resolved,
            authProfiles: {
                agentId: configureAgentId,
                store: authStore,
            },
        });
        if (candidates.length === 0) {
            throw new Error("No configurable secret-bearing fields found for this agent scope.");
        }
        const sourceChoices = toSourceChoices(stagedConfig);
        const hasDerivedCandidates = candidates.some((candidate) => candidate.isDerived === true);
        let showDerivedCandidates = false;
        while (true) {
            const visibleCandidates = showDerivedCandidates
                ? candidates
                : candidates.filter((candidate) => candidate.isDerived !== true);
            const options = visibleCandidates.map((candidate) => ({
                value: configureCandidateKey(candidate),
                label: candidate.label,
                hint: [
                    candidate.configFile === "auth-profiles.json" ? "auth-profiles.json" : "openclaw.json",
                    candidate.isDerived === true ? "derived" : undefined,
                ]
                    .filter(Boolean)
                    .join(" | "),
            }));
            options.push({
                value: "__create_auth_profile__",
                label: "Create auth profile mapping",
                hint: `Add a new auth-profiles target for agent ${configureAgentId}`,
            });
            if (hasDerivedCandidates) {
                options.push({
                    value: "__toggle_derived__",
                    label: showDerivedCandidates ? "Hide derived targets" : "Show derived targets",
                    hint: showDerivedCandidates
                        ? "Show only fields authored directly in config"
                        : "Include normalized/derived aliases",
                });
            }
            if (selectedByPath.size > 0) {
                options.unshift({
                    value: "__done__",
                    label: "Done",
                    hint: "Finish and run preflight",
                });
            }
            const selectedPath = assertNoCancel(await (0, prompts_1.select)({
                message: "Select credential field",
                options,
            }), "Secrets configure cancelled.");
            if (selectedPath === "__done__") {
                break;
            }
            if (selectedPath === "__create_auth_profile__") {
                const createdCandidate = await promptNewAuthProfileCandidate(configureAgentId);
                const key = configureCandidateKey(createdCandidate);
                const existingIndex = candidates.findIndex((entry) => configureCandidateKey(entry) === key);
                if (existingIndex >= 0) {
                    candidates[existingIndex] = createdCandidate;
                }
                else {
                    candidates.push(createdCandidate);
                }
                continue;
            }
            if (selectedPath === "__toggle_derived__") {
                showDerivedCandidates = !showDerivedCandidates;
                continue;
            }
            const candidate = visibleCandidates.find((entry) => configureCandidateKey(entry) === selectedPath);
            if (!candidate) {
                throw new Error(`Unknown configure target: ${selectedPath}`);
            }
            const candidateKey = configureCandidateKey(candidate);
            const priorSelection = selectedByPath.get(candidateKey);
            const existingRef = priorSelection?.ref ?? candidate.existingRef;
            const sourceInitialValue = existingRef && hasSourceChoice(sourceChoices, existingRef.source)
                ? existingRef.source
                : undefined;
            const source = assertNoCancel(await (0, prompts_1.select)({
                message: "Secret source",
                options: sourceChoices,
                initialValue: sourceInitialValue,
            }), "Secrets configure cancelled.");
            const defaultAlias = (0, ref_contract_js_1.resolveDefaultSecretProviderAlias)(stagedConfig, source, {
                preferFirstProviderForSource: true,
            });
            const providerInitialValue = existingRef?.source === source ? existingRef.provider : defaultAlias;
            const provider = assertNoCancel(await (0, prompts_1.text)({
                message: "Provider alias",
                initialValue: providerInitialValue,
                validate: (value) => {
                    const trimmed = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(value) ?? "";
                    if (!trimmed) {
                        return "Required";
                    }
                    if (!(0, ref_contract_js_1.isValidSecretProviderAlias)(trimmed)) {
                        return "Must match /^[a-z][a-z0-9_-]{0,63}$/";
                    }
                    return undefined;
                },
            }), "Secrets configure cancelled.");
            const providerAlias = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(provider) ?? "";
            const suggestedIdFromExistingRef = existingRef?.source === source ? existingRef.id : undefined;
            let suggestedId = suggestedIdFromExistingRef;
            if (!suggestedId && source === "env") {
                suggestedId = resolveSuggestedEnvSecretId(candidate);
            }
            if (!suggestedId && source === "file") {
                const configuredProvider = stagedConfig.secrets?.providers?.[providerAlias];
                if (configuredProvider?.source === "file" && configuredProvider.mode === "singleValue") {
                    suggestedId = "value";
                }
            }
            const id = assertNoCancel(await (0, prompts_1.text)({
                message: "Secret id",
                initialValue: suggestedId,
                validate: (value) => {
                    const trimmed = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(value) ?? "";
                    if (!trimmed) {
                        return "Required";
                    }
                    if (source === "exec" && !(0, ref_contract_js_1.isValidExecSecretRefId)(trimmed)) {
                        return (0, ref_contract_js_1.formatExecSecretRefIdValidationMessage)();
                    }
                    return undefined;
                },
            }), "Secrets configure cancelled.");
            const ref = {
                source,
                provider: providerAlias,
                id: (0, string_coerce_js_1.normalizeStringifiedOptionalString)(id) ?? "",
            };
            if (ref.source === "exec" && !allowExecInPreflight) {
                const staticError = (0, exec_resolution_policy_js_1.getSkippedExecRefStaticError)({
                    ref,
                    config: stagedConfig,
                });
                if (staticError) {
                    throw new Error(staticError);
                }
            }
            else {
                const resolved = await (0, resolve_js_1.resolveSecretRefValue)(ref, {
                    config: stagedConfig,
                    env,
                });
                (0, secret_value_js_1.assertExpectedResolvedSecretValue)({
                    value: resolved,
                    expected: candidate.expectedResolvedValue,
                    errorMessage: candidate.expectedResolvedValue === "string"
                        ? `Ref ${ref.source}:${ref.provider}:${ref.id} did not resolve to a non-empty string.`
                        : `Ref ${ref.source}:${ref.provider}:${ref.id} did not resolve to a supported value type.`,
                });
            }
            const next = {
                ...candidate,
                ref,
            };
            selectedByPath.set(candidateKey, next);
            const addMore = assertNoCancel(await (0, prompts_1.confirm)({
                message: "Configure another credential?",
                initialValue: true,
            }), "Secrets configure cancelled.");
            if (!addMore) {
                break;
            }
        }
    }
    if (!(0, configure_plan_js_1.hasConfigurePlanChanges)({ selectedTargets: selectedByPath, providerChanges })) {
        throw new Error("No secrets changes were selected.");
    }
    const plan = (0, configure_plan_js_1.buildSecretsConfigurePlan)({
        selectedTargets: selectedByPath,
        providerChanges,
    });
    const preflight = await (0, apply_js_1.runSecretsApply)({
        plan,
        env,
        write: false,
        allowExec: allowExecInPreflight,
    });
    return { plan, preflight };
}
