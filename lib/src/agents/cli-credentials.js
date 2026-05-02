"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetCliCredentialCachesForTest = resetCliCredentialCachesForTest;
exports.readClaudeCliCredentials = readClaudeCliCredentials;
exports.readClaudeCliCredentialsCached = readClaudeCliCredentialsCached;
exports.writeClaudeCliKeychainCredentials = writeClaudeCliKeychainCredentials;
exports.writeClaudeCliFileCredentials = writeClaudeCliFileCredentials;
exports.writeClaudeCliCredentials = writeClaudeCliCredentials;
exports.writeCodexCliKeychainCredentials = writeCodexCliKeychainCredentials;
exports.writeCodexCliFileCredentials = writeCodexCliFileCredentials;
exports.writeCodexCliCredentials = writeCodexCliCredentials;
exports.readCodexCliCredentials = readCodexCliCredentials;
exports.readCodexCliCredentialsCached = readCodexCliCredentialsCached;
exports.readMiniMaxCliCredentialsCached = readMiniMaxCliCredentialsCached;
const node_child_process_1 = require("node:child_process");
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const errors_js_1 = require("../infra/errors.js");
const json_file_js_1 = require("../infra/json-file.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const utils_js_1 = require("../utils.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("agents/auth-profiles");
const CLAUDE_CLI_CREDENTIALS_RELATIVE_PATH = ".claude/.credentials.json";
const CODEX_CLI_AUTH_FILENAME = "auth.json";
const MINIMAX_CLI_CREDENTIALS_RELATIVE_PATH = ".minimax/oauth_creds.json";
const CLAUDE_CLI_KEYCHAIN_SERVICE = "Claude Code-credentials";
const CLAUDE_CLI_KEYCHAIN_ACCOUNT = "Claude Code";
let claudeCliCache = null;
let codexCliCache = null;
let minimaxCliCache = null;
function resetCliCredentialCachesForTest() {
    claudeCliCache = null;
    codexCliCache = null;
    minimaxCliCache = null;
}
function resolveClaudeCliCredentialsPath(homeDir) {
    const baseDir = homeDir ?? (0, utils_js_1.resolveUserPath)("~");
    return node_path_1.default.join(baseDir, CLAUDE_CLI_CREDENTIALS_RELATIVE_PATH);
}
function parseClaudeCliOauthCredential(claudeOauth) {
    if (!claudeOauth || typeof claudeOauth !== "object") {
        return null;
    }
    const accessToken = claudeOauth.accessToken;
    const refreshToken = claudeOauth.refreshToken;
    const expiresAt = claudeOauth.expiresAt;
    if (typeof accessToken !== "string" || !accessToken) {
        return null;
    }
    if (typeof expiresAt !== "number" || !Number.isFinite(expiresAt) || expiresAt <= 0) {
        return null;
    }
    if (typeof refreshToken === "string" && refreshToken) {
        return {
            type: "oauth",
            provider: "anthropic",
            access: accessToken,
            refresh: refreshToken,
            expires: expiresAt,
        };
    }
    return {
        type: "token",
        provider: "anthropic",
        token: accessToken,
        expires: expiresAt,
    };
}
function resolveCodexHomePath(codexHome) {
    const configured = codexHome ?? process.env.CODEX_HOME;
    const home = configured ? (0, utils_js_1.resolveUserPath)(configured) : (0, utils_js_1.resolveUserPath)("~/.codex");
    try {
        return node_fs_1.default.realpathSync.native(home);
    }
    catch {
        return home;
    }
}
function resolveMiniMaxCliCredentialsPath(homeDir) {
    const baseDir = homeDir ?? (0, utils_js_1.resolveUserPath)("~");
    return node_path_1.default.join(baseDir, MINIMAX_CLI_CREDENTIALS_RELATIVE_PATH);
}
function readFileMtimeMs(filePath) {
    try {
        return node_fs_1.default.statSync(filePath).mtimeMs;
    }
    catch {
        return null;
    }
}
function readCachedCliCredential(options) {
    const { ttlMs, cache, cacheKey, read, setCache, readSourceFingerprint } = options;
    if (ttlMs <= 0) {
        return read();
    }
    const now = Date.now();
    const sourceFingerprint = readSourceFingerprint?.();
    if (cache &&
        cache.cacheKey === cacheKey &&
        cache.sourceFingerprint === sourceFingerprint &&
        now - cache.readAt < ttlMs) {
        return cache.value;
    }
    const value = read();
    const cachedSourceFingerprint = readSourceFingerprint?.();
    if (!readSourceFingerprint || cachedSourceFingerprint === sourceFingerprint) {
        setCache({
            value,
            readAt: now,
            cacheKey,
            sourceFingerprint: cachedSourceFingerprint,
        });
    }
    else {
        setCache(null);
    }
    return value;
}
function computeCodexKeychainAccount(codexHome) {
    const hash = (0, node_crypto_1.createHash)("sha256").update(codexHome).digest("hex");
    return `cli|${hash.slice(0, 16)}`;
}
function resolveCodexKeychainParams(options) {
    return {
        platform: options?.platform ?? process.platform,
        execSyncImpl: options?.execSync ?? node_child_process_1.execSync,
        codexHome: resolveCodexHomePath(options?.codexHome),
    };
}
function decodeJwtExpiryMs(token) {
    const parts = token.split(".");
    if (parts.length < 2) {
        return null;
    }
    try {
        const payloadRaw = Buffer.from(parts[1], "base64url").toString("utf8");
        const payload = JSON.parse(payloadRaw);
        return typeof payload.exp === "number" && Number.isFinite(payload.exp) && payload.exp > 0
            ? payload.exp * 1000
            : null;
    }
    catch {
        return null;
    }
}
function readCodexKeychainAuthRecord(options) {
    const { platform, execSyncImpl, codexHome } = resolveCodexKeychainParams(options);
    if (platform !== "darwin") {
        return null;
    }
    const account = computeCodexKeychainAccount(codexHome);
    try {
        const secret = execSyncImpl(`security find-generic-password -s "Codex Auth" -a "${account}" -w`, {
            encoding: "utf8",
            timeout: 5000,
            stdio: ["pipe", "pipe", "pipe"],
        }).trim();
        const parsed = JSON.parse(secret);
        return parsed;
    }
    catch {
        return null;
    }
}
function readCodexKeychainCredentials(options) {
    const parsed = readCodexKeychainAuthRecord(options);
    if (!parsed) {
        return null;
    }
    const tokens = parsed.tokens;
    try {
        const accessToken = tokens?.access_token;
        const refreshToken = tokens?.refresh_token;
        if (typeof accessToken !== "string" || !accessToken) {
            return null;
        }
        if (typeof refreshToken !== "string" || !refreshToken) {
            return null;
        }
        // No explicit expiry stored; treat as fresh for an hour from last_refresh or now.
        const lastRefreshRaw = parsed.last_refresh;
        const lastRefresh = typeof lastRefreshRaw === "string" || typeof lastRefreshRaw === "number"
            ? new Date(lastRefreshRaw).getTime()
            : Date.now();
        const fallbackExpiry = Number.isFinite(lastRefresh)
            ? lastRefresh + 60 * 60 * 1000
            : Date.now() + 60 * 60 * 1000;
        const expires = decodeJwtExpiryMs(accessToken) ?? fallbackExpiry;
        const accountId = typeof tokens?.account_id === "string" ? tokens.account_id : undefined;
        log.info("read codex credentials from keychain", {
            source: "keychain",
            expires: new Date(expires).toISOString(),
        });
        return {
            type: "oauth",
            provider: "openai-codex",
            access: accessToken,
            refresh: refreshToken,
            expires,
            accountId,
        };
    }
    catch {
        return null;
    }
}
function readPortalCliOauthCredentials(credPath, provider) {
    const raw = (0, json_file_js_1.loadJsonFile)(credPath);
    if (!raw || typeof raw !== "object") {
        return null;
    }
    const data = raw;
    const accessToken = data.access_token;
    const refreshToken = data.refresh_token;
    const expiresAt = data.expiry_date;
    if (typeof accessToken !== "string" || !accessToken) {
        return null;
    }
    if (typeof refreshToken !== "string" || !refreshToken) {
        return null;
    }
    if (typeof expiresAt !== "number" || !Number.isFinite(expiresAt)) {
        return null;
    }
    return {
        type: "oauth",
        provider,
        access: accessToken,
        refresh: refreshToken,
        expires: expiresAt,
    };
}
function readMiniMaxCliCredentials(options) {
    const credPath = resolveMiniMaxCliCredentialsPath(options?.homeDir);
    return readPortalCliOauthCredentials(credPath, "minimax-portal");
}
function readClaudeCliKeychainCredentials(execSyncImpl = node_child_process_1.execSync) {
    try {
        const result = execSyncImpl(`security find-generic-password -s "${CLAUDE_CLI_KEYCHAIN_SERVICE}" -w`, { encoding: "utf8", timeout: 5000, stdio: ["pipe", "pipe", "pipe"] });
        const data = JSON.parse(result.trim());
        return parseClaudeCliOauthCredential(data?.claudeAiOauth);
    }
    catch {
        return null;
    }
}
function readClaudeCliCredentials(options) {
    const platform = options?.platform ?? process.platform;
    if (platform === "darwin" && options?.allowKeychainPrompt !== false) {
        const keychainCreds = readClaudeCliKeychainCredentials(options?.execSync);
        if (keychainCreds) {
            log.info("read anthropic credentials from claude cli keychain", {
                type: keychainCreds.type,
            });
            return keychainCreds;
        }
    }
    const credPath = resolveClaudeCliCredentialsPath(options?.homeDir);
    const raw = (0, json_file_js_1.loadJsonFile)(credPath);
    if (!raw || typeof raw !== "object") {
        return null;
    }
    const data = raw;
    return parseClaudeCliOauthCredential(data.claudeAiOauth);
}
function readClaudeCliCredentialsCached(options) {
    return readCachedCliCredential({
        ttlMs: options?.ttlMs ?? 0,
        cache: claudeCliCache,
        cacheKey: resolveClaudeCliCredentialsPath(options?.homeDir),
        read: () => readClaudeCliCredentials({
            allowKeychainPrompt: options?.allowKeychainPrompt,
            platform: options?.platform,
            homeDir: options?.homeDir,
            execSync: options?.execSync,
        }),
        setCache: (next) => {
            claudeCliCache = next;
        },
    });
}
function writeClaudeCliKeychainCredentials(newCredentials, options) {
    const execFileSyncImpl = options?.execFileSync ?? node_child_process_1.execFileSync;
    try {
        const existingResult = execFileSyncImpl("security", ["find-generic-password", "-s", CLAUDE_CLI_KEYCHAIN_SERVICE, "-w"], { encoding: "utf8", timeout: 5000, stdio: ["pipe", "pipe", "pipe"] });
        const existingData = JSON.parse(existingResult.trim());
        const existingOauth = existingData?.claudeAiOauth;
        if (!existingOauth || typeof existingOauth !== "object") {
            return false;
        }
        existingData.claudeAiOauth = {
            ...existingOauth,
            accessToken: newCredentials.access,
            refreshToken: newCredentials.refresh,
            expiresAt: newCredentials.expires,
        };
        const newValue = JSON.stringify(existingData);
        // Use execFileSync to avoid shell interpretation of user-controlled token values.
        // This prevents command injection via $() or backtick expansion in OAuth tokens.
        execFileSyncImpl("security", [
            "add-generic-password",
            "-U",
            "-s",
            CLAUDE_CLI_KEYCHAIN_SERVICE,
            "-a",
            CLAUDE_CLI_KEYCHAIN_ACCOUNT,
            "-w",
            newValue,
        ], { encoding: "utf8", timeout: 5000, stdio: ["pipe", "pipe", "pipe"] });
        log.info("wrote refreshed credentials to claude cli keychain", {
            expires: new Date(newCredentials.expires).toISOString(),
        });
        return true;
    }
    catch (error) {
        log.warn("failed to write credentials to claude cli keychain", {
            error: (0, errors_js_1.formatErrorMessage)(error),
        });
        return false;
    }
}
function writeClaudeCliFileCredentials(newCredentials, options) {
    const credPath = resolveClaudeCliCredentialsPath(options?.homeDir);
    if (!node_fs_1.default.existsSync(credPath)) {
        return false;
    }
    try {
        const raw = (0, json_file_js_1.loadJsonFile)(credPath);
        if (!raw || typeof raw !== "object") {
            return false;
        }
        const data = raw;
        const existingOauth = data.claudeAiOauth;
        if (!existingOauth || typeof existingOauth !== "object") {
            return false;
        }
        data.claudeAiOauth = {
            ...existingOauth,
            accessToken: newCredentials.access,
            refreshToken: newCredentials.refresh,
            expiresAt: newCredentials.expires,
        };
        (0, json_file_js_1.saveJsonFile)(credPath, data);
        log.info("wrote refreshed credentials to claude cli file", {
            expires: new Date(newCredentials.expires).toISOString(),
        });
        return true;
    }
    catch (error) {
        log.warn("failed to write credentials to claude cli file", {
            error: (0, errors_js_1.formatErrorMessage)(error),
        });
        return false;
    }
}
function writeClaudeCliCredentials(newCredentials, options) {
    const platform = options?.platform ?? process.platform;
    const writeKeychain = options?.writeKeychain ?? writeClaudeCliKeychainCredentials;
    const writeFile = options?.writeFile ??
        ((credentials, fileOptions) => writeClaudeCliFileCredentials(credentials, fileOptions));
    if (platform === "darwin") {
        const didWriteKeychain = writeKeychain(newCredentials);
        if (didWriteKeychain) {
            return true;
        }
    }
    return writeFile(newCredentials, { homeDir: options?.homeDir });
}
function buildUpdatedCodexAuthRecord(existing, newCredentials) {
    const next = existing ? { ...existing } : {};
    const existingTokens = next.tokens && typeof next.tokens === "object" ? next.tokens : {};
    next.auth_mode = next.auth_mode ?? "chatgpt";
    next.tokens = {
        ...existingTokens,
        access_token: newCredentials.access,
        refresh_token: newCredentials.refresh,
        ...(typeof newCredentials.accountId === "string" && newCredentials.accountId.trim().length > 0
            ? { account_id: newCredentials.accountId }
            : {}),
    };
    next.last_refresh = new Date().toISOString();
    return next;
}
function writeCodexCliKeychainCredentials(newCredentials, options) {
    const { platform, codexHome } = resolveCodexKeychainParams(options);
    if (platform !== "darwin") {
        return false;
    }
    const existing = readCodexKeychainAuthRecord(options);
    if (!existing) {
        return false;
    }
    const execFileSyncImpl = options?.execFileSync ?? node_child_process_1.execFileSync;
    const account = computeCodexKeychainAccount(codexHome);
    const next = buildUpdatedCodexAuthRecord(existing, newCredentials);
    try {
        execFileSyncImpl("security", ["add-generic-password", "-U", "-s", "Codex Auth", "-a", account, "-w", JSON.stringify(next)], { encoding: "utf8", timeout: 5000, stdio: ["pipe", "pipe", "pipe"] });
        codexCliCache = null;
        log.info("wrote refreshed credentials to codex cli keychain", {
            expires: new Date(newCredentials.expires).toISOString(),
        });
        return true;
    }
    catch (error) {
        log.warn("failed to write credentials to codex cli keychain", {
            error: (0, errors_js_1.formatErrorMessage)(error),
        });
        return false;
    }
}
function writeCodexCliFileCredentials(newCredentials, options) {
    const codexHome = resolveCodexHomePath(options?.codexHome);
    const authPath = node_path_1.default.join(codexHome, CODEX_CLI_AUTH_FILENAME);
    if (!node_fs_1.default.existsSync(authPath)) {
        return false;
    }
    try {
        const raw = (0, json_file_js_1.loadJsonFile)(authPath);
        if (!raw || typeof raw !== "object") {
            return false;
        }
        const next = buildUpdatedCodexAuthRecord(raw, newCredentials);
        (0, json_file_js_1.saveJsonFile)(authPath, next);
        codexCliCache = null;
        log.info("wrote refreshed credentials to codex cli file", {
            expires: new Date(newCredentials.expires).toISOString(),
        });
        return true;
    }
    catch (error) {
        log.warn("failed to write credentials to codex cli file", {
            error: (0, errors_js_1.formatErrorMessage)(error),
        });
        return false;
    }
}
function writeCodexCliCredentials(newCredentials, options) {
    const platform = options?.platform ?? process.platform;
    const writeKeychain = options?.writeKeychain ?? writeCodexCliKeychainCredentials;
    const writeFile = options?.writeFile ??
        ((credentials, fileOptions) => writeCodexCliFileCredentials(credentials, fileOptions));
    if (platform === "darwin" &&
        writeKeychain(newCredentials, {
            codexHome: options?.codexHome,
            platform,
            execSync: options?.execSync,
            execFileSync: options?.execFileSync,
        })) {
        return true;
    }
    return writeFile(newCredentials, { codexHome: options?.codexHome });
}
function readCodexCliCredentials(options) {
    const keychain = readCodexKeychainCredentials({
        codexHome: options?.codexHome,
        platform: options?.platform,
        execSync: options?.execSync,
    });
    if (keychain) {
        return keychain;
    }
    const authPath = node_path_1.default.join(resolveCodexHomePath(options?.codexHome), CODEX_CLI_AUTH_FILENAME);
    const raw = (0, json_file_js_1.loadJsonFile)(authPath);
    if (!raw || typeof raw !== "object") {
        return null;
    }
    const data = raw;
    const tokens = data.tokens;
    if (!tokens || typeof tokens !== "object") {
        return null;
    }
    const accessToken = tokens.access_token;
    const refreshToken = tokens.refresh_token;
    if (typeof accessToken !== "string" || !accessToken) {
        return null;
    }
    if (typeof refreshToken !== "string" || !refreshToken) {
        return null;
    }
    let fallbackExpiry;
    try {
        const stat = node_fs_1.default.statSync(authPath);
        fallbackExpiry = stat.mtimeMs + 60 * 60 * 1000;
    }
    catch {
        fallbackExpiry = Date.now() + 60 * 60 * 1000;
    }
    const expires = decodeJwtExpiryMs(accessToken) ?? fallbackExpiry;
    return {
        type: "oauth",
        provider: "openai-codex",
        access: accessToken,
        refresh: refreshToken,
        expires,
        accountId: typeof tokens.account_id === "string" ? tokens.account_id : undefined,
    };
}
function readCodexCliCredentialsCached(options) {
    const authPath = node_path_1.default.join(resolveCodexHomePath(options?.codexHome), CODEX_CLI_AUTH_FILENAME);
    return readCachedCliCredential({
        ttlMs: options?.ttlMs ?? 0,
        cache: codexCliCache,
        cacheKey: `${options?.platform ?? process.platform}|${authPath}`,
        read: () => readCodexCliCredentials({
            codexHome: options?.codexHome,
            platform: options?.platform,
            execSync: options?.execSync,
        }),
        setCache: (next) => {
            codexCliCache = next;
        },
        readSourceFingerprint: () => readFileMtimeMs(authPath),
    });
}
function readMiniMaxCliCredentialsCached(options) {
    const credPath = resolveMiniMaxCliCredentialsPath(options?.homeDir);
    return readCachedCliCredential({
        ttlMs: options?.ttlMs ?? 0,
        cache: minimaxCliCache,
        cacheKey: credPath,
        read: () => readMiniMaxCliCredentials({ homeDir: options?.homeDir }),
        setCache: (next) => {
            minimaxCliCache = next;
        },
        readSourceFingerprint: () => readFileMtimeMs(credPath),
    });
}
