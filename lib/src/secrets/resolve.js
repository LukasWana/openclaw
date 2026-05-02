"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SecretRefResolutionError = exports.SecretProviderResolutionError = void 0;
exports.isProviderScopedSecretResolutionError = isProviderScopedSecretResolutionError;
exports.resolveSecretRefValues = resolveSecretRefValues;
exports.resolveSecretRefValue = resolveSecretRefValue;
exports.resolveSecretRefString = resolveSecretRefString;
const node_child_process_1 = require("node:child_process");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const errors_js_1 = require("../infra/errors.js");
const audit_fs_js_1 = require("../security/audit-fs.js");
const scan_paths_js_1 = require("../security/scan-paths.js");
const utils_js_1 = require("../utils.js");
const run_with_concurrency_js_1 = require("../utils/run-with-concurrency.js");
const json_pointer_js_1 = require("./json-pointer.js");
const ref_contract_js_1 = require("./ref-contract.js");
const shared_js_1 = require("./shared.js");
const DEFAULT_PROVIDER_CONCURRENCY = 4;
const DEFAULT_MAX_REFS_PER_PROVIDER = 512;
const DEFAULT_MAX_BATCH_BYTES = 256 * 1024;
const DEFAULT_FILE_MAX_BYTES = 1024 * 1024;
const DEFAULT_FILE_TIMEOUT_MS = 5000;
const DEFAULT_EXEC_TIMEOUT_MS = 5000;
const DEFAULT_EXEC_MAX_OUTPUT_BYTES = 1024 * 1024;
const WINDOWS_ABS_PATH_PATTERN = /^[A-Za-z]:[\\/]/;
const WINDOWS_UNC_PATH_PATTERN = /^\\\\[^\\]+\\[^\\]+/;
class SecretProviderResolutionError extends Error {
    constructor(params) {
        super(params.message, params.cause !== undefined ? { cause: params.cause } : undefined);
        this.scope = "provider";
        this.name = "SecretProviderResolutionError";
        this.source = params.source;
        this.provider = params.provider;
    }
}
exports.SecretProviderResolutionError = SecretProviderResolutionError;
class SecretRefResolutionError extends Error {
    constructor(params) {
        super(params.message, params.cause !== undefined ? { cause: params.cause } : undefined);
        this.scope = "ref";
        this.name = "SecretRefResolutionError";
        this.source = params.source;
        this.provider = params.provider;
        this.refId = params.refId;
    }
}
exports.SecretRefResolutionError = SecretRefResolutionError;
function isProviderScopedSecretResolutionError(value) {
    return value instanceof SecretProviderResolutionError;
}
function isSecretResolutionError(value) {
    return (value instanceof SecretProviderResolutionError || value instanceof SecretRefResolutionError);
}
function providerResolutionError(params) {
    return new SecretProviderResolutionError(params);
}
function refResolutionError(params) {
    return new SecretRefResolutionError(params);
}
function throwUnknownProviderResolutionError(params) {
    if (isSecretResolutionError(params.err)) {
        throw params.err;
    }
    throw providerResolutionError({
        source: params.source,
        provider: params.provider,
        message: (0, errors_js_1.formatErrorMessage)(params.err),
        cause: params.err,
    });
}
async function readFileStatOrThrow(pathname, label) {
    const stat = await (0, audit_fs_js_1.safeStat)(pathname);
    if (!stat.ok) {
        throw new Error(`${label} is not readable: ${pathname}`);
    }
    if (stat.isDir) {
        throw new Error(`${label} must be a file: ${pathname}`);
    }
    return stat;
}
function isAbsolutePathname(value) {
    return (node_path_1.default.isAbsolute(value) ||
        WINDOWS_ABS_PATH_PATTERN.test(value) ||
        WINDOWS_UNC_PATH_PATTERN.test(value));
}
function resolveResolutionLimits(config) {
    const resolution = config.secrets?.resolution;
    return {
        maxProviderConcurrency: (0, shared_js_1.normalizePositiveInt)(resolution?.maxProviderConcurrency, DEFAULT_PROVIDER_CONCURRENCY),
        maxRefsPerProvider: (0, shared_js_1.normalizePositiveInt)(resolution?.maxRefsPerProvider, DEFAULT_MAX_REFS_PER_PROVIDER),
        maxBatchBytes: (0, shared_js_1.normalizePositiveInt)(resolution?.maxBatchBytes, DEFAULT_MAX_BATCH_BYTES),
    };
}
function toProviderKey(source, provider) {
    return `${source}:${provider}`;
}
function resolveConfiguredProvider(ref, config) {
    const providerConfig = config.secrets?.providers?.[ref.provider];
    if (!providerConfig) {
        if (ref.source === "env" && ref.provider === (0, ref_contract_js_1.resolveDefaultSecretProviderAlias)(config, "env")) {
            return { source: "env" };
        }
        throw providerResolutionError({
            source: ref.source,
            provider: ref.provider,
            message: `Secret provider "${ref.provider}" is not configured (ref: ${ref.source}:${ref.provider}:${ref.id}).`,
        });
    }
    if (providerConfig.source !== ref.source) {
        throw providerResolutionError({
            source: ref.source,
            provider: ref.provider,
            message: `Secret provider "${ref.provider}" has source "${providerConfig.source}" but ref requests "${ref.source}".`,
        });
    }
    return providerConfig;
}
async function assertSecurePath(params) {
    if (!isAbsolutePathname(params.targetPath)) {
        throw new Error(`${params.label} must be an absolute path.`);
    }
    let effectivePath = params.targetPath;
    let stat = await readFileStatOrThrow(effectivePath, params.label);
    if (stat.isSymlink) {
        if (!params.allowSymlinkPath) {
            throw new Error(`${params.label} must not be a symlink: ${effectivePath}`);
        }
        try {
            effectivePath = await promises_1.default.realpath(effectivePath);
        }
        catch {
            throw new Error(`${params.label} symlink target is not readable: ${params.targetPath}`);
        }
        if (!isAbsolutePathname(effectivePath)) {
            throw new Error(`${params.label} resolved symlink target must be an absolute path.`);
        }
        stat = await readFileStatOrThrow(effectivePath, params.label);
        if (stat.isSymlink) {
            throw new Error(`${params.label} symlink target must not be a symlink: ${effectivePath}`);
        }
    }
    if (params.trustedDirs && params.trustedDirs.length > 0) {
        const trusted = params.trustedDirs.map((entry) => (0, utils_js_1.resolveUserPath)(entry));
        const inTrustedDir = trusted.some((dir) => (0, scan_paths_js_1.isPathInside)(dir, effectivePath));
        if (!inTrustedDir) {
            throw new Error(`${params.label} is outside trustedDirs: ${effectivePath}`);
        }
    }
    if (params.allowInsecurePath) {
        return effectivePath;
    }
    const perms = await (0, audit_fs_js_1.inspectPathPermissions)(effectivePath);
    if (!perms.ok) {
        throw new Error(`${params.label} permissions could not be verified: ${effectivePath}`);
    }
    const writableByOthers = perms.worldWritable || perms.groupWritable;
    const readableByOthers = perms.worldReadable || perms.groupReadable;
    if (writableByOthers || (!params.allowReadableByOthers && readableByOthers)) {
        throw new Error(`${params.label} permissions are too open: ${effectivePath}`);
    }
    if (process.platform === "win32" && perms.source === "unknown") {
        throw new Error(`${params.label} ACL verification unavailable on Windows for ${effectivePath}. Set allowInsecurePath=true for this provider to bypass this check when the path is trusted.`);
    }
    if (process.platform !== "win32" && typeof process.getuid === "function" && stat.uid != null) {
        const uid = process.getuid();
        if (stat.uid !== uid) {
            throw new Error(`${params.label} must be owned by the current user (uid=${uid}): ${effectivePath}`);
        }
    }
    return effectivePath;
}
async function readFileProviderPayload(params) {
    const cacheKey = params.providerName;
    const cache = params.cache;
    const cachedFilePayload = cache?.filePayloadByProvider?.get(cacheKey);
    if (cachedFilePayload) {
        return await cachedFilePayload;
    }
    const filePath = (0, utils_js_1.resolveUserPath)(params.providerConfig.path);
    const readPromise = (async () => {
        const secureFilePath = await assertSecurePath({
            targetPath: filePath,
            label: `secrets.providers.${params.providerName}.path`,
        });
        const timeoutMs = (0, shared_js_1.normalizePositiveInt)(params.providerConfig.timeoutMs, DEFAULT_FILE_TIMEOUT_MS);
        const maxBytes = (0, shared_js_1.normalizePositiveInt)(params.providerConfig.maxBytes, DEFAULT_FILE_MAX_BYTES);
        const abortController = new AbortController();
        const timeoutErrorMessage = `File provider "${params.providerName}" timed out after ${timeoutMs}ms.`;
        let timeoutHandle = null;
        const timeoutPromise = new Promise((_resolve, reject) => {
            timeoutHandle = setTimeout(() => {
                abortController.abort();
                reject(new Error(timeoutErrorMessage));
            }, timeoutMs);
        });
        try {
            const payload = await Promise.race([
                promises_1.default.readFile(secureFilePath, { signal: abortController.signal }),
                timeoutPromise,
            ]);
            if (payload.byteLength > maxBytes) {
                throw new Error(`File provider "${params.providerName}" exceeded maxBytes (${maxBytes}).`);
            }
            const text = payload.toString("utf8");
            if (params.providerConfig.mode === "singleValue") {
                return text.replace(/\r?\n$/, "");
            }
            const parsed = JSON.parse(text);
            if (!(0, shared_js_1.isRecord)(parsed)) {
                throw new Error(`File provider "${params.providerName}" payload is not a JSON object.`);
            }
            return parsed;
        }
        catch (error) {
            if (error instanceof Error && error.name === "AbortError") {
                throw new Error(timeoutErrorMessage, { cause: error });
            }
            throw error;
        }
        finally {
            if (timeoutHandle) {
                clearTimeout(timeoutHandle);
            }
        }
    })();
    if (cache) {
        cache.filePayloadByProvider ?? (cache.filePayloadByProvider = new Map());
        cache.filePayloadByProvider.set(cacheKey, readPromise);
    }
    return await readPromise;
}
async function resolveEnvRefs(params) {
    const resolved = new Map();
    const allowlist = params.providerConfig.allowlist
        ? new Set(params.providerConfig.allowlist)
        : null;
    for (const ref of params.refs) {
        if (allowlist && !allowlist.has(ref.id)) {
            throw refResolutionError({
                source: "env",
                provider: params.providerName,
                refId: ref.id,
                message: `Environment variable "${ref.id}" is not allowlisted in secrets.providers.${params.providerName}.allowlist.`,
            });
        }
        const envValue = params.env[ref.id];
        if (!(0, shared_js_1.isNonEmptyString)(envValue)) {
            throw refResolutionError({
                source: "env",
                provider: params.providerName,
                refId: ref.id,
                message: `Environment variable "${ref.id}" is missing or empty.`,
            });
        }
        resolved.set(ref.id, envValue);
    }
    return resolved;
}
async function resolveFileRefs(params) {
    let payload;
    try {
        payload = await readFileProviderPayload({
            providerName: params.providerName,
            providerConfig: params.providerConfig,
            cache: params.cache,
        });
    }
    catch (err) {
        throwUnknownProviderResolutionError({
            source: "file",
            provider: params.providerName,
            err,
        });
    }
    const mode = params.providerConfig.mode ?? "json";
    const resolved = new Map();
    if (mode === "singleValue") {
        for (const ref of params.refs) {
            if (ref.id !== ref_contract_js_1.SINGLE_VALUE_FILE_REF_ID) {
                throw refResolutionError({
                    source: "file",
                    provider: params.providerName,
                    refId: ref.id,
                    message: `singleValue file provider "${params.providerName}" expects ref id "${ref_contract_js_1.SINGLE_VALUE_FILE_REF_ID}".`,
                });
            }
            resolved.set(ref.id, payload);
        }
        return resolved;
    }
    for (const ref of params.refs) {
        try {
            resolved.set(ref.id, (0, json_pointer_js_1.readJsonPointer)(payload, ref.id, { onMissing: "throw" }));
        }
        catch (err) {
            throw refResolutionError({
                source: "file",
                provider: params.providerName,
                refId: ref.id,
                message: (0, errors_js_1.formatErrorMessage)(err),
                cause: err,
            });
        }
    }
    return resolved;
}
function isIgnorableStdinWriteError(error) {
    if (typeof error !== "object" || error === null || !("code" in error)) {
        return false;
    }
    const code = String(error.code);
    return code === "EPIPE" || code === "ERR_STREAM_DESTROYED";
}
async function runExecResolver(params) {
    return await new Promise((resolve, reject) => {
        const child = (0, node_child_process_1.spawn)(params.command, params.args, {
            cwd: params.cwd,
            env: params.env,
            stdio: ["pipe", "pipe", "pipe"],
            shell: false,
            windowsHide: true,
        });
        let settled = false;
        let stdout = "";
        let stderr = "";
        let timedOut = false;
        let noOutputTimedOut = false;
        let outputBytes = 0;
        let noOutputTimer = null;
        const timeoutTimer = setTimeout(() => {
            timedOut = true;
            child.kill("SIGKILL");
        }, params.timeoutMs);
        const clearTimers = () => {
            clearTimeout(timeoutTimer);
            if (noOutputTimer) {
                clearTimeout(noOutputTimer);
                noOutputTimer = null;
            }
        };
        const armNoOutputTimer = () => {
            if (noOutputTimer) {
                clearTimeout(noOutputTimer);
            }
            noOutputTimer = setTimeout(() => {
                noOutputTimedOut = true;
                child.kill("SIGKILL");
            }, params.noOutputTimeoutMs);
        };
        const append = (chunk, target) => {
            const text = typeof chunk === "string" ? chunk : chunk.toString("utf8");
            outputBytes += Buffer.byteLength(text, "utf8");
            if (outputBytes > params.maxOutputBytes) {
                child.kill("SIGKILL");
                if (!settled) {
                    settled = true;
                    clearTimers();
                    reject(new Error(`Exec provider output exceeded maxOutputBytes (${params.maxOutputBytes}).`));
                }
                return;
            }
            if (target === "stdout") {
                stdout += text;
            }
            else {
                stderr += text;
            }
            armNoOutputTimer();
        };
        armNoOutputTimer();
        child.on("error", (error) => {
            if (settled) {
                return;
            }
            settled = true;
            clearTimers();
            reject(error);
        });
        child.stdout?.on("data", (chunk) => append(chunk, "stdout"));
        child.stderr?.on("data", (chunk) => append(chunk, "stderr"));
        child.on("close", (code, signal) => {
            if (settled) {
                return;
            }
            settled = true;
            clearTimers();
            resolve({
                stdout,
                stderr,
                code,
                signal,
                termination: noOutputTimedOut ? "no-output-timeout" : timedOut ? "timeout" : "exit",
            });
        });
        const handleStdinError = (error) => {
            if (isIgnorableStdinWriteError(error) || settled) {
                return;
            }
            settled = true;
            clearTimers();
            reject(error instanceof Error ? error : new Error(String(error)));
        };
        child.stdin?.on("error", handleStdinError);
        try {
            child.stdin?.end(params.input);
        }
        catch (error) {
            handleStdinError(error);
        }
    });
}
function parseExecValues(params) {
    const trimmed = params.stdout.trim();
    if (!trimmed) {
        throw providerResolutionError({
            source: "exec",
            provider: params.providerName,
            message: `Exec provider "${params.providerName}" returned empty stdout.`,
        });
    }
    let parsed;
    if (!params.jsonOnly && params.ids.length === 1) {
        try {
            parsed = JSON.parse(trimmed);
        }
        catch {
            return { [params.ids[0]]: trimmed };
        }
    }
    else {
        try {
            parsed = JSON.parse(trimmed);
        }
        catch {
            throw providerResolutionError({
                source: "exec",
                provider: params.providerName,
                message: `Exec provider "${params.providerName}" returned invalid JSON.`,
            });
        }
    }
    if (!(0, shared_js_1.isRecord)(parsed)) {
        if (!params.jsonOnly && params.ids.length === 1 && typeof parsed === "string") {
            return { [params.ids[0]]: parsed };
        }
        throw providerResolutionError({
            source: "exec",
            provider: params.providerName,
            message: `Exec provider "${params.providerName}" response must be an object.`,
        });
    }
    if (parsed.protocolVersion !== 1) {
        throw providerResolutionError({
            source: "exec",
            provider: params.providerName,
            message: `Exec provider "${params.providerName}" protocolVersion must be 1.`,
        });
    }
    const responseValues = parsed.values;
    if (!(0, shared_js_1.isRecord)(responseValues)) {
        throw providerResolutionError({
            source: "exec",
            provider: params.providerName,
            message: `Exec provider "${params.providerName}" response missing "values".`,
        });
    }
    const responseErrors = (0, shared_js_1.isRecord)(parsed.errors) ? parsed.errors : null;
    const out = {};
    for (const id of params.ids) {
        if (responseErrors && id in responseErrors) {
            const entry = responseErrors[id];
            if ((0, shared_js_1.isRecord)(entry) && typeof entry.message === "string" && entry.message.trim()) {
                throw refResolutionError({
                    source: "exec",
                    provider: params.providerName,
                    refId: id,
                    message: `Exec provider "${params.providerName}" failed for id "${id}" (${entry.message.trim()}).`,
                });
            }
            throw refResolutionError({
                source: "exec",
                provider: params.providerName,
                refId: id,
                message: `Exec provider "${params.providerName}" failed for id "${id}".`,
            });
        }
        if (!(id in responseValues)) {
            throw refResolutionError({
                source: "exec",
                provider: params.providerName,
                refId: id,
                message: `Exec provider "${params.providerName}" response missing id "${id}".`,
            });
        }
        out[id] = responseValues[id];
    }
    return out;
}
async function resolveExecRefs(params) {
    const ids = [...new Set(params.refs.map((ref) => ref.id))];
    if (ids.length > params.limits.maxRefsPerProvider) {
        throw providerResolutionError({
            source: "exec",
            provider: params.providerName,
            message: `Exec provider "${params.providerName}" exceeded maxRefsPerProvider (${params.limits.maxRefsPerProvider}).`,
        });
    }
    const commandPath = (0, utils_js_1.resolveUserPath)(params.providerConfig.command);
    let secureCommandPath;
    try {
        secureCommandPath = await assertSecurePath({
            targetPath: commandPath,
            label: `secrets.providers.${params.providerName}.command`,
            trustedDirs: params.providerConfig.trustedDirs,
            allowInsecurePath: params.providerConfig.allowInsecurePath,
            allowReadableByOthers: true,
            allowSymlinkPath: params.providerConfig.allowSymlinkCommand,
        });
    }
    catch (err) {
        throwUnknownProviderResolutionError({
            source: "exec",
            provider: params.providerName,
            err,
        });
    }
    const requestPayload = {
        protocolVersion: 1,
        provider: params.providerName,
        ids,
    };
    const input = JSON.stringify(requestPayload);
    if (Buffer.byteLength(input, "utf8") > params.limits.maxBatchBytes) {
        throw providerResolutionError({
            source: "exec",
            provider: params.providerName,
            message: `Exec provider "${params.providerName}" request exceeded maxBatchBytes (${params.limits.maxBatchBytes}).`,
        });
    }
    const childEnv = {};
    for (const key of params.providerConfig.passEnv ?? []) {
        const value = params.env[key];
        if (value !== undefined) {
            childEnv[key] = value;
        }
    }
    for (const [key, value] of Object.entries(params.providerConfig.env ?? {})) {
        childEnv[key] = value;
    }
    const timeoutMs = (0, shared_js_1.normalizePositiveInt)(params.providerConfig.timeoutMs, DEFAULT_EXEC_TIMEOUT_MS);
    const noOutputTimeoutMs = (0, shared_js_1.normalizePositiveInt)(params.providerConfig.noOutputTimeoutMs, timeoutMs);
    const maxOutputBytes = (0, shared_js_1.normalizePositiveInt)(params.providerConfig.maxOutputBytes, DEFAULT_EXEC_MAX_OUTPUT_BYTES);
    const jsonOnly = params.providerConfig.jsonOnly ?? true;
    let result;
    try {
        result = await runExecResolver({
            command: secureCommandPath,
            args: params.providerConfig.args ?? [],
            cwd: node_path_1.default.dirname(secureCommandPath),
            env: childEnv,
            input,
            timeoutMs,
            noOutputTimeoutMs,
            maxOutputBytes,
        });
    }
    catch (err) {
        throwUnknownProviderResolutionError({
            source: "exec",
            provider: params.providerName,
            err,
        });
    }
    if (result.termination === "timeout") {
        throw providerResolutionError({
            source: "exec",
            provider: params.providerName,
            message: `Exec provider "${params.providerName}" timed out after ${timeoutMs}ms.`,
        });
    }
    if (result.termination === "no-output-timeout") {
        throw providerResolutionError({
            source: "exec",
            provider: params.providerName,
            message: `Exec provider "${params.providerName}" produced no output for ${noOutputTimeoutMs}ms.`,
        });
    }
    if (result.code !== 0) {
        throw providerResolutionError({
            source: "exec",
            provider: params.providerName,
            message: `Exec provider "${params.providerName}" exited with code ${String(result.code)}.`,
        });
    }
    let values;
    try {
        values = parseExecValues({
            providerName: params.providerName,
            ids,
            stdout: result.stdout,
            jsonOnly,
        });
    }
    catch (err) {
        throwUnknownProviderResolutionError({
            source: "exec",
            provider: params.providerName,
            err,
        });
    }
    const resolved = new Map();
    for (const id of ids) {
        resolved.set(id, values[id]);
    }
    return resolved;
}
async function resolveProviderRefs(params) {
    try {
        if (params.providerConfig.source === "env") {
            return await resolveEnvRefs({
                refs: params.refs,
                providerName: params.providerName,
                providerConfig: params.providerConfig,
                env: params.options.env ?? process.env,
            });
        }
        if (params.providerConfig.source === "file") {
            return await resolveFileRefs({
                refs: params.refs,
                providerName: params.providerName,
                providerConfig: params.providerConfig,
                cache: params.options.cache,
            });
        }
        if (params.providerConfig.source === "exec") {
            return await resolveExecRefs({
                refs: params.refs,
                providerName: params.providerName,
                providerConfig: params.providerConfig,
                env: params.options.env ?? process.env,
                limits: params.limits,
            });
        }
        throw providerResolutionError({
            source: params.source,
            provider: params.providerName,
            message: `Unsupported secret provider source "${String(params.providerConfig.source)}".`,
        });
    }
    catch (err) {
        return throwUnknownProviderResolutionError({
            source: params.source,
            provider: params.providerName,
            err,
        });
    }
}
async function resolveSecretRefValues(refs, options) {
    if (refs.length === 0) {
        return new Map();
    }
    const limits = resolveResolutionLimits(options.config);
    const uniqueRefs = new Map();
    for (const ref of refs) {
        const id = ref.id.trim();
        if (!id) {
            throw new Error("Secret reference id is empty.");
        }
        if (ref.source === "exec" && !(0, ref_contract_js_1.isValidExecSecretRefId)(id)) {
            throw new Error(`${(0, ref_contract_js_1.formatExecSecretRefIdValidationMessage)()} (ref: ${ref.source}:${ref.provider}:${id}).`);
        }
        uniqueRefs.set((0, ref_contract_js_1.secretRefKey)(ref), { ...ref, id });
    }
    const grouped = new Map();
    for (const ref of uniqueRefs.values()) {
        const key = toProviderKey(ref.source, ref.provider);
        const existing = grouped.get(key);
        if (existing) {
            existing.refs.push(ref);
            continue;
        }
        grouped.set(key, { source: ref.source, providerName: ref.provider, refs: [ref] });
    }
    const tasks = [...grouped.values()].map((group) => async () => {
        if (group.refs.length > limits.maxRefsPerProvider) {
            throw providerResolutionError({
                source: group.source,
                provider: group.providerName,
                message: `Secret provider "${group.providerName}" exceeded maxRefsPerProvider (${limits.maxRefsPerProvider}).`,
            });
        }
        const providerConfig = resolveConfiguredProvider(group.refs[0], options.config);
        const values = await resolveProviderRefs({
            refs: group.refs,
            source: group.source,
            providerName: group.providerName,
            providerConfig,
            options,
            limits,
        });
        return { group, values };
    });
    const taskResults = await (0, run_with_concurrency_js_1.runTasksWithConcurrency)({
        tasks,
        limit: limits.maxProviderConcurrency,
        errorMode: "stop",
    });
    if (taskResults.hasError) {
        throw taskResults.firstError;
    }
    const resolved = new Map();
    for (const result of taskResults.results) {
        for (const ref of result.group.refs) {
            if (!result.values.has(ref.id)) {
                throw refResolutionError({
                    source: result.group.source,
                    provider: result.group.providerName,
                    refId: ref.id,
                    message: `Secret provider "${result.group.providerName}" did not return id "${ref.id}".`,
                });
            }
            resolved.set((0, ref_contract_js_1.secretRefKey)(ref), result.values.get(ref.id));
        }
    }
    return resolved;
}
async function resolveSecretRefValue(ref, options) {
    const cache = options.cache;
    const key = (0, ref_contract_js_1.secretRefKey)(ref);
    const cachedResolvedValue = cache?.resolvedByRefKey?.get(key);
    if (cachedResolvedValue) {
        return await cachedResolvedValue;
    }
    const promise = (async () => {
        const resolved = await resolveSecretRefValues([ref], options);
        if (!resolved.has(key)) {
            throw refResolutionError({
                source: ref.source,
                provider: ref.provider,
                refId: ref.id,
                message: `Secret reference "${key}" resolved to no value.`,
            });
        }
        return resolved.get(key);
    })();
    if (cache) {
        cache.resolvedByRefKey ?? (cache.resolvedByRefKey = new Map());
        cache.resolvedByRefKey.set(key, promise);
    }
    return await promise;
}
async function resolveSecretRefString(ref, options) {
    const resolved = await resolveSecretRefValue(ref, options);
    if (!(0, shared_js_1.isNonEmptyString)(resolved)) {
        throw new Error(`Secret reference "${ref.source}:${ref.provider}:${ref.id}" resolved to a non-string or empty value.`);
    }
    return resolved;
}
