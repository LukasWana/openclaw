"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isRefreshTokenReusedError = isRefreshTokenReusedError;
exports.resetOAuthRefreshQueuesForTest = resetOAuthRefreshQueuesForTest;
exports.normalizeAuthIdentityToken = normalizeAuthIdentityToken;
exports.normalizeAuthEmailToken = normalizeAuthEmailToken;
exports.isSameOAuthIdentity = isSameOAuthIdentity;
exports.isSafeToCopyOAuthIdentity = isSafeToCopyOAuthIdentity;
exports.resolveApiKeyForProfile = resolveApiKeyForProfile;
const oauth_1 = require("@mariozechner/pi-ai/oauth");
const config_js_1 = require("../../config/config.js");
const types_secrets_js_1 = require("../../config/types.secrets.js");
const errors_js_1 = require("../../infra/errors.js");
const file_lock_js_1 = require("../../infra/file-lock.js");
const provider_runtime_runtime_js_1 = require("../../plugins/provider-runtime.runtime.js");
const resolve_js_1 = require("../../secrets/resolve.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const chutes_oauth_js_1 = require("../chutes-oauth.js");
const constants_js_1 = require("./constants.js");
const credential_state_js_1 = require("./credential-state.js");
const doctor_js_1 = require("./doctor.js");
const effective_oauth_js_1 = require("./effective-oauth.js");
const external_cli_sync_js_1 = require("./external-cli-sync.js");
const paths_js_1 = require("./paths.js");
const policy_js_1 = require("./policy.js");
const repair_js_1 = require("./repair.js");
const store_js_1 = require("./store.js");
function listOAuthProviderIds() {
    if (typeof oauth_1.getOAuthProviders !== "function") {
        return [];
    }
    const providers = (0, oauth_1.getOAuthProviders)();
    if (!Array.isArray(providers)) {
        return [];
    }
    return providers
        .map((provider) => provider &&
        typeof provider === "object" &&
        "id" in provider &&
        typeof provider.id === "string"
        ? provider.id
        : undefined)
        .filter((providerId) => typeof providerId === "string");
}
const OAUTH_PROVIDER_IDS = new Set(listOAuthProviderIds());
const isOAuthProvider = (provider) => OAUTH_PROVIDER_IDS.has(provider);
const resolveOAuthProvider = (provider) => isOAuthProvider(provider) ? provider : null;
/** Bearer-token auth modes that are interchangeable (oauth tokens and raw tokens). */
const BEARER_AUTH_MODES = new Set(["oauth", "token"]);
const isCompatibleModeType = (mode, type) => {
    if (!mode || !type) {
        return false;
    }
    if (mode === type) {
        return true;
    }
    // Both token and oauth represent bearer-token auth paths — allow bidirectional compat.
    return BEARER_AUTH_MODES.has(mode) && BEARER_AUTH_MODES.has(type);
};
function isProfileConfigCompatible(params) {
    const profileConfig = params.cfg?.auth?.profiles?.[params.profileId];
    if (profileConfig && profileConfig.provider !== params.provider) {
        return false;
    }
    if (profileConfig && !isCompatibleModeType(profileConfig.mode, params.mode)) {
        return false;
    }
    return true;
}
async function buildOAuthApiKey(provider, credentials) {
    const formatted = await (0, provider_runtime_runtime_js_1.formatProviderAuthProfileApiKeyWithPlugin)({
        provider,
        context: credentials,
    });
    return typeof formatted === "string" && formatted.length > 0 ? formatted : credentials.access;
}
function buildApiKeyProfileResult(params) {
    return {
        apiKey: params.apiKey,
        provider: params.provider,
        email: params.email,
    };
}
async function buildOAuthProfileResult(params) {
    return buildApiKeyProfileResult({
        apiKey: await buildOAuthApiKey(params.provider, params.credentials),
        provider: params.provider,
        email: params.email,
    });
}
function extractErrorMessage(error) {
    return (0, errors_js_1.formatErrorMessage)(error);
}
function isRefreshTokenReusedError(error) {
    const message = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(extractErrorMessage(error));
    return (message.includes("refresh_token_reused") ||
        message.includes("refresh token has already been used") ||
        message.includes("already been used to generate a new access token"));
}
function hasOAuthCredentialChanged(previous, current) {
    return (previous.access !== current.access ||
        previous.refresh !== current.refresh ||
        previous.expires !== current.expires);
}
async function loadFreshStoredOAuthCredential(params) {
    const reloadedStore = (0, store_js_1.loadAuthProfileStoreForSecretsRuntime)(params.agentDir);
    const reloaded = reloadedStore.profiles[params.profileId];
    if (reloaded?.type !== "oauth" ||
        reloaded.provider !== params.provider ||
        !(0, external_cli_sync_js_1.hasUsableOAuthCredential)(reloaded)) {
        return null;
    }
    if (params.requireChange &&
        params.previous &&
        !hasOAuthCredentialChanged(params.previous, reloaded)) {
        return null;
    }
    return reloaded;
}
function adoptNewerMainOAuthCredential(params) {
    if (!params.agentDir) {
        return null;
    }
    try {
        const mainStore = (0, store_js_1.ensureAuthProfileStore)(undefined);
        const mainCred = mainStore.profiles[params.profileId];
        if (mainCred?.type === "oauth" &&
            mainCred.provider === params.cred.provider &&
            Number.isFinite(mainCred.expires) &&
            (!Number.isFinite(params.cred.expires) || mainCred.expires > params.cred.expires) &&
            // Defense-in-depth against cross-account leaks: refuse on positive
            // mismatch, identity regression, or non-overlapping-field
            // credentials. Tolerates the pure upgrade case where the sub has
            // no identity metadata yet and main does.
            isSafeToCopyOAuthIdentity(params.cred, mainCred)) {
            params.store.profiles[params.profileId] = { ...mainCred };
            (0, store_js_1.saveAuthProfileStore)(params.store, params.agentDir);
            constants_js_1.log.info("adopted newer OAuth credentials from main agent", {
                profileId: params.profileId,
                agentDir: params.agentDir,
                expires: new Date(mainCred.expires).toISOString(),
            });
            return mainCred;
        }
    }
    catch (err) {
        // Best-effort: don't crash if main agent store is missing or unreadable.
        constants_js_1.log.debug("adoptNewerMainOAuthCredential failed", {
            profileId: params.profileId,
            error: (0, errors_js_1.formatErrorMessage)(err),
        });
    }
    return null;
}
// In-process serialization: callers for the same provider+profileId are
// chained so only one enters doRefreshOAuthTokenWithLock at a time.
// Necessary because withFileLock is re-entrant within the same PID
// (HELD_LOCKS short-circuits), which would otherwise let two concurrent
// same-PID callers both pass the file lock gate and race to refresh.
//
// The key is `${provider}\0${profileId}` (matching the cross-agent file
// lock key) so two profiles that happen to share a profileId across
// providers do not needlessly serialize against each other.
const refreshQueues = new Map();
function refreshQueueKey(provider, profileId) {
    return `${provider}\u0000${profileId}`;
}
/**
 * Wrap an async call with a deadline after which the caller sees a
 * timeout rejection and releases its locks. Used on the OAuth refresh
 * critical section so the in-flight lock cannot outlive
 * OAUTH_REFRESH_LOCK_OPTIONS.stale.
 *
 * LIMITATION: this does NOT cancel the underlying work. JavaScript
 * promises are not cancellable and the pi-ai OAuth stack does not
 * currently accept an AbortSignal. When the deadline fires the caller
 * moves on and releases its file lock, but the original `fn()` promise
 * keeps running in the background. That means a slow upstream refresh
 * could still burn a refresh token well after we have given up on it,
 * and a waiting peer that has now taken the lock may hit
 * `refresh_token_reused`.
 *
 * The existing `isRefreshTokenReusedError` recovery path is the backstop
 * for that residual case — it reloads from the main store and adopts if
 * another agent's refresh has since landed. A fuller fix requires
 * plumbing `AbortSignal` through the refresh stack into the HTTP
 * client; tracked as a follow-up.
 */
async function withRefreshCallTimeout(label, timeoutMs, fn) {
    let timeoutHandle;
    try {
        return await new Promise((resolve, reject) => {
            timeoutHandle = setTimeout(() => {
                reject(new Error(`OAuth refresh call "${label}" exceeded hard timeout (${timeoutMs}ms)`));
            }, timeoutMs);
            fn().then(resolve, reject);
        });
    }
    finally {
        if (timeoutHandle) {
            clearTimeout(timeoutHandle);
        }
    }
}
/**
 * Drop any in-flight entries in the module-level refresh queue. Intended
 * exclusively for tests that exercise the concurrent-refresh surface; a
 * timed-out test can leave pending gates in the map and confuse subsequent
 * tests that share the same Vitest worker.
 */
function resetOAuthRefreshQueuesForTest() {
    refreshQueues.clear();
}
async function refreshOAuthTokenWithLock(params) {
    const key = refreshQueueKey(params.provider, params.profileId);
    const prev = refreshQueues.get(key) ?? Promise.resolve();
    let release;
    const gate = new Promise((r) => {
        release = r;
    });
    refreshQueues.set(key, gate);
    try {
        await prev;
        return await doRefreshOAuthTokenWithLock(params);
    }
    finally {
        release();
        if (refreshQueues.get(key) === gate) {
            refreshQueues.delete(key);
        }
    }
}
/**
 * Mirror a refreshed OAuth credential back into the main-agent store so peer
 * agents adopt it on their next `adoptNewerMainOAuthCredential` pass instead
 * of racing to refresh the (now-single-used) refresh token.
 *
 * Identity binding (CWE-284): we require positive evidence the existing main
 * credential and the refreshed credential belong to the same account before
 * overwriting. If both sides expose `accountId` (strongest signal, Codex CLI)
 * they must match; otherwise if both expose `email` they must match (case-
 * insensitive, trimmed). Provider-only matches are not sufficient because
 * nothing guarantees two agents with the same profileId are authenticated as
 * the same user. This prevents a compromised sub-agent from poisoning the
 * main store's credentials.
 *
 * Serialization: uses `updateAuthProfileStoreWithLock` so the read-modify-
 * write takes the main-store lock and cannot race with other main-store
 * writers (e.g. `updateAuthProfileStoreWithLock` in other flows, CLI-sync).
 *
 * Intentionally best-effort: a failure here must not fail the caller's
 * refresh, since the credential has already been persisted to the agent's
 * own store and returned to the requester.
 */
function normalizeAuthIdentityToken(value) {
    const trimmed = value?.trim();
    return trimmed ? trimmed : undefined;
}
function normalizeAuthEmailToken(value) {
    return normalizeAuthIdentityToken(value)?.toLowerCase();
}
/**
 * Returns true if `existing` and `incoming` provably belong to the same
 * account. Used to gate cross-agent credential mirroring.
 *
 * The rule is intentionally strict to satisfy the CWE-284 model:
 *   1. If one side carries identity metadata (accountId or email) and the
 *      other does not, refuse — we have no evidence they match.
 *   2. If both sides carry identity, a shared field must match (accountId
 *      wins over email when both present). If the two sides carry identity
 *      in non-overlapping fields (one has only accountId, the other only
 *      email), refuse.
 *   3. If neither side carries identity, return true: no evidence of
 *      mismatch and provider equality is checked separately by the caller.
 *
 * The previous permissive behaviour (fall back to `true` whenever a strict
 * comparison could not be made) was unsafe: a sub-agent whose refreshed
 * credential lacked identity metadata could overwrite a known-account main
 * credential that had it, allowing cross-account poisoning through the
 * mirror path.
 */
function isSameOAuthIdentity(existing, incoming) {
    const aAcct = normalizeAuthIdentityToken(existing.accountId);
    const bAcct = normalizeAuthIdentityToken(incoming.accountId);
    const aEmail = normalizeAuthEmailToken(existing.email);
    const bEmail = normalizeAuthEmailToken(incoming.email);
    const aHasIdentity = aAcct !== undefined || aEmail !== undefined;
    const bHasIdentity = bAcct !== undefined || bEmail !== undefined;
    // Asymmetric identity evidence — refuse. We cannot prove the two
    // credentials belong to the same account.
    if (aHasIdentity !== bHasIdentity) {
        return false;
    }
    // Both sides carry identity — require a positive match on a shared field.
    if (aHasIdentity) {
        if (aAcct !== undefined && bAcct !== undefined) {
            return aAcct === bAcct;
        }
        if (aEmail !== undefined && bEmail !== undefined) {
            return aEmail === bEmail;
        }
        // Identity metadata is present on both sides but in non-overlapping
        // fields (one has accountId, the other has only email, or vice versa).
        // No shared field to compare — refuse rather than guess.
        return false;
    }
    // Neither side carries identity metadata — provider equality is checked
    // separately by the caller; no evidence of mismatch here.
    return true;
}
/**
 * Identity gate used for both directions of credential copy:
 *   - mirror (sub-agent refresh -> main agent store)
 *   - adopt (main agent store -> sub-agent store)
 *
 * Rule: allow the copy iff
 *   1. no positive identity mismatch — if both sides expose the same
 *      identity field (accountId or email), the values must match, AND
 *   2. the incoming credential carries at least as much identity
 *      evidence as the existing one — if existing has accountId/email,
 *      incoming must carry the same field, AND
 *   3. when both sides carry identity but in non-overlapping fields
 *      (existing has only accountId, incoming has only email, or vice
 *      versa) we cannot positively prove the same account and the copy
 *      is refused.
 *
 * Accepts:
 *   - matching accountId (positive match on strongest field)
 *   - matching email when accountId is absent on both sides
 *   - neither side carries identity (no evidence of mismatch)
 *   - existing has no identity, incoming has identity (UPGRADE: adds
 *     the marker without dropping anything)
 *
 * Refuses:
 *   - mismatching accountId or email on a shared field (CWE-284 core)
 *   - incoming drops an identity field present on existing (regression
 *     that would later let a wrong-account peer pass this gate)
 *   - non-overlapping fields (no comparable positive match)
 *
 * Design note: this is a single unified rule for both copy directions.
 * The rule is deliberately one-sided because "existing" is whatever is
 * about to be overwritten and "incoming" is the new data — the
 * constraint is the same regardless of whether existing is main or sub.
 */
function isSafeToCopyOAuthIdentity(existing, incoming) {
    const aAcct = normalizeAuthIdentityToken(existing.accountId);
    const bAcct = normalizeAuthIdentityToken(incoming.accountId);
    const aEmail = normalizeAuthEmailToken(existing.email);
    const bEmail = normalizeAuthEmailToken(incoming.email);
    // (1) Positive match on a shared field, if one exists.
    if (aAcct !== undefined && bAcct !== undefined) {
        return aAcct === bAcct;
    }
    if (aEmail !== undefined && bEmail !== undefined) {
        return aEmail === bEmail;
    }
    // No shared comparable field beyond this point.
    const aHasIdentity = aAcct !== undefined || aEmail !== undefined;
    // (2) Refuse if existing has any identity evidence that incoming lacks.
    //     That covers both the "drop" case (incoming has nothing) and the
    //     "non-overlapping fields" case (existing has accountId only,
    //     incoming has email only, or vice versa).
    if (aHasIdentity) {
        return false;
    }
    // (3) Existing has no identity. Either incoming has none either
    //     (allowed: no evidence of mismatch) or incoming adds identity
    //     (allowed: pure upgrade, no loss).
    return true;
}
async function mirrorRefreshedCredentialIntoMainStore(params) {
    try {
        const mainPath = (0, paths_js_1.resolveAuthStorePath)(undefined);
        (0, paths_js_1.ensureAuthStoreFile)(mainPath);
        await (0, store_js_1.updateAuthProfileStoreWithLock)({
            agentDir: undefined,
            updater: (store) => {
                const existing = store.profiles[params.profileId];
                if (existing && existing.type !== "oauth") {
                    return false;
                }
                if (existing && existing.provider !== params.refreshed.provider) {
                    return false;
                }
                // Identity binding for the mirror direction, using the unified
                // copy-safety gate. Accepts upgrades (main has no accountId yet,
                // incoming does) while refusing positive mismatches, identity
                // regressions, and non-overlapping-field credentials.
                if (existing && !isSafeToCopyOAuthIdentity(existing, params.refreshed)) {
                    constants_js_1.log.warn("refused to mirror OAuth credential: identity mismatch or regression", {
                        profileId: params.profileId,
                    });
                    return false;
                }
                // Only overwrite when the incoming credential is strictly fresher
                // (or main has no usable expiry). Prevents clobbering a concurrent
                // successful refresh performed by the main agent itself.
                if (existing &&
                    Number.isFinite(existing.expires) &&
                    Number.isFinite(params.refreshed.expires) &&
                    existing.expires >= params.refreshed.expires) {
                    return false;
                }
                store.profiles[params.profileId] = { ...params.refreshed };
                constants_js_1.log.debug("mirrored refreshed OAuth credential to main agent store", {
                    profileId: params.profileId,
                    expires: Number.isFinite(params.refreshed.expires)
                        ? new Date(params.refreshed.expires).toISOString()
                        : undefined,
                });
                return true;
            },
        });
    }
    catch (err) {
        constants_js_1.log.debug("mirrorRefreshedCredentialIntoMainStore failed", {
            profileId: params.profileId,
            error: (0, errors_js_1.formatErrorMessage)(err),
        });
    }
}
async function doRefreshOAuthTokenWithLock(params) {
    const authPath = (0, paths_js_1.resolveAuthStorePath)(params.agentDir);
    (0, paths_js_1.ensureAuthStoreFile)(authPath);
    // Two-layer coordination:
    //   1. Global refresh lock keyed on sha256(profileId): every agent trying
    //      to refresh the same profile acquires the same file lock, so only
    //      one HTTP refresh is in-flight at a time (#26322).
    //   2. Per-store lock (AUTH_STORE_LOCK_OPTIONS) on this agent's
    //      auth-profiles.json: serializes the refresh's read-modify-writes
    //      with other writers of the same store (e.g. usage/profile updates
    //      via updateAuthProfileStoreWithLock, CLI sync).
    // Lock acquisition order is always refresh -> per-store; non-refresh code
    // paths only take the per-store lock, so no cycle is possible.
    const globalRefreshLockPath = (0, paths_js_1.resolveOAuthRefreshLockPath)(params.provider, params.profileId);
    return await (0, file_lock_js_1.withFileLock)(globalRefreshLockPath, constants_js_1.OAUTH_REFRESH_LOCK_OPTIONS, async () => (0, file_lock_js_1.withFileLock)(authPath, constants_js_1.AUTH_STORE_LOCK_OPTIONS, async () => {
        // Locked refresh must bypass runtime snapshots so we can adopt fresher
        // on-disk credentials written by another refresh attempt.
        const store = (0, store_js_1.loadAuthProfileStoreForSecretsRuntime)(params.agentDir);
        const cred = store.profiles[params.profileId];
        if (!cred || cred.type !== "oauth") {
            return null;
        }
        if ((0, external_cli_sync_js_1.hasUsableOAuthCredential)(cred)) {
            return {
                apiKey: await buildOAuthApiKey(cred.provider, cred),
                newCredentials: cred,
            };
        }
        // Inside-the-lock recheck: a prior agent that already held this lock may
        // have completed a refresh and mirrored its fresh credential into the
        // main store. If so, adopt into the local store and return without
        // issuing another HTTP refresh. This is what turns N serialized
        // refreshes into 1 refresh + (N-1) adoptions, preventing the
        // `refresh_token_reused` storm reported in #26322.
        if (params.agentDir) {
            try {
                const mainStore = (0, store_js_1.loadAuthProfileStoreForSecretsRuntime)(undefined);
                const mainCred = mainStore.profiles[params.profileId];
                if (mainCred?.type === "oauth" &&
                    mainCred.provider === cred.provider &&
                    (0, external_cli_sync_js_1.hasUsableOAuthCredential)(mainCred) &&
                    // Defense-in-depth identity gate. Tolerates the pure upgrade
                    // case (sub predates identity capture) but refuses positive
                    // mismatch, identity regression, and non-overlapping fields.
                    isSafeToCopyOAuthIdentity(cred, mainCred)) {
                    store.profiles[params.profileId] = { ...mainCred };
                    (0, store_js_1.saveAuthProfileStore)(store, params.agentDir);
                    constants_js_1.log.info("adopted fresh OAuth credential from main store (under refresh lock)", {
                        profileId: params.profileId,
                        agentDir: params.agentDir,
                        expires: new Date(mainCred.expires).toISOString(),
                    });
                    return {
                        apiKey: await buildOAuthApiKey(mainCred.provider, mainCred),
                        newCredentials: mainCred,
                    };
                }
                else if (mainCred?.type === "oauth" &&
                    mainCred.provider === cred.provider &&
                    (0, external_cli_sync_js_1.hasUsableOAuthCredential)(mainCred) &&
                    !isSafeToCopyOAuthIdentity(cred, mainCred)) {
                    // Main has fresh creds but they belong to a DIFFERENT account —
                    // record the refusal so operators can diagnose, then proceed to
                    // our own refresh rather than leaking credentials.
                    constants_js_1.log.warn("refused to adopt fresh main-store OAuth credential: identity mismatch", {
                        profileId: params.profileId,
                        agentDir: params.agentDir,
                    });
                }
            }
            catch (err) {
                constants_js_1.log.debug("inside-lock main-store adoption failed; proceeding to refresh", {
                    profileId: params.profileId,
                    error: (0, errors_js_1.formatErrorMessage)(err),
                });
            }
        }
        const externallyManaged = (0, external_cli_sync_js_1.readExternalCliBootstrapCredential)({
            profileId: params.profileId,
            credential: cred,
        });
        if (externallyManaged) {
            if ((0, external_cli_sync_js_1.shouldReplaceStoredOAuthCredential)(cred, externallyManaged) &&
                !(0, external_cli_sync_js_1.areOAuthCredentialsEquivalent)(cred, externallyManaged)) {
                store.profiles[params.profileId] = externallyManaged;
                (0, store_js_1.saveAuthProfileStore)(store, params.agentDir);
            }
            if ((0, external_cli_sync_js_1.hasUsableOAuthCredential)(externallyManaged)) {
                return {
                    apiKey: await buildOAuthApiKey(externallyManaged.provider, externallyManaged),
                    newCredentials: externallyManaged,
                };
            }
        }
        const pluginRefreshed = await withRefreshCallTimeout(`refreshProviderOAuthCredentialWithPlugin(${cred.provider})`, constants_js_1.OAUTH_REFRESH_CALL_TIMEOUT_MS, () => (0, provider_runtime_runtime_js_1.refreshProviderOAuthCredentialWithPlugin)({
            provider: cred.provider,
            context: cred,
        }));
        if (pluginRefreshed) {
            const refreshedCredentials = {
                ...cred,
                ...pluginRefreshed,
                type: "oauth",
            };
            store.profiles[params.profileId] = refreshedCredentials;
            (0, store_js_1.saveAuthProfileStore)(store, params.agentDir);
            if (params.agentDir) {
                const mainPath = (0, paths_js_1.resolveAuthStorePath)(undefined);
                if (mainPath !== authPath) {
                    await mirrorRefreshedCredentialIntoMainStore({
                        profileId: params.profileId,
                        refreshed: refreshedCredentials,
                    });
                }
            }
            return {
                apiKey: await buildOAuthApiKey(cred.provider, refreshedCredentials),
                newCredentials: refreshedCredentials,
            };
        }
        const oauthCreds = { [cred.provider]: cred };
        const result = cred.provider === "chutes"
            ? await (async () => {
                const newCredentials = await withRefreshCallTimeout(`refreshChutesTokens(${cred.provider})`, constants_js_1.OAUTH_REFRESH_CALL_TIMEOUT_MS, () => (0, chutes_oauth_js_1.refreshChutesTokens)({ credential: cred }));
                return { apiKey: newCredentials.access, newCredentials };
            })()
            : await (async () => {
                const oauthProvider = resolveOAuthProvider(cred.provider);
                if (!oauthProvider) {
                    return null;
                }
                if (typeof oauth_1.getOAuthApiKey !== "function") {
                    return null;
                }
                return await withRefreshCallTimeout(`getOAuthApiKey(${oauthProvider})`, constants_js_1.OAUTH_REFRESH_CALL_TIMEOUT_MS, () => (0, oauth_1.getOAuthApiKey)(oauthProvider, oauthCreds));
            })();
        if (!result) {
            return null;
        }
        const mergedCred = {
            ...cred,
            ...result.newCredentials,
            type: "oauth",
        };
        store.profiles[params.profileId] = mergedCred;
        (0, store_js_1.saveAuthProfileStore)(store, params.agentDir);
        // Mirror the refreshed credential back into the main-agent store while
        // both locks are still held (refresh lock + this agent's store lock)
        // plus we'll take main-store lock inside the mirror. Doing this inside
        // the refresh lock closes the cross-process race window where a second
        // agent could acquire the refresh lock between our lock release and
        // our main-store write, see only stale main creds, and redundantly
        // refresh (reproducing refresh_token_reused).
        if (params.agentDir) {
            const mainPath = (0, paths_js_1.resolveAuthStorePath)(undefined);
            if (mainPath !== authPath) {
                await mirrorRefreshedCredentialIntoMainStore({
                    profileId: params.profileId,
                    refreshed: mergedCred,
                });
            }
        }
        return result;
    }));
}
async function tryResolveOAuthProfile(params) {
    const { cfg, store, profileId } = params;
    const cred = store.profiles[profileId];
    if (!cred || cred.type !== "oauth") {
        return null;
    }
    if (!isProfileConfigCompatible({
        cfg,
        profileId,
        provider: cred.provider,
        mode: cred.type,
    })) {
        return null;
    }
    const effectiveCred = (0, effective_oauth_js_1.resolveEffectiveOAuthCredential)({
        profileId,
        credential: cred,
    });
    if ((0, external_cli_sync_js_1.hasUsableOAuthCredential)(effectiveCred)) {
        return await buildOAuthProfileResult({
            provider: effectiveCred.provider,
            credentials: effectiveCred,
            email: effectiveCred.email ?? cred.email,
        });
    }
    const refreshed = await refreshOAuthTokenWithLock({
        profileId,
        provider: cred.provider,
        agentDir: params.agentDir,
    });
    if (!refreshed) {
        return null;
    }
    return buildApiKeyProfileResult({
        apiKey: refreshed.apiKey,
        provider: cred.provider,
        email: cred.email,
    });
}
async function resolveProfileSecretString(params) {
    let resolvedValue = params.value?.trim();
    if (resolvedValue) {
        const inlineRef = (0, types_secrets_js_1.coerceSecretRef)(resolvedValue, params.refDefaults);
        if (inlineRef) {
            try {
                resolvedValue = await (0, resolve_js_1.resolveSecretRefString)(inlineRef, {
                    config: params.configForRefResolution,
                    env: process.env,
                    cache: params.cache,
                });
            }
            catch (err) {
                constants_js_1.log.debug(params.inlineFailureMessage, {
                    profileId: params.profileId,
                    provider: params.provider,
                    error: (0, errors_js_1.formatErrorMessage)(err),
                });
            }
        }
    }
    const explicitRef = (0, types_secrets_js_1.coerceSecretRef)(params.valueRef, params.refDefaults);
    if (!resolvedValue && explicitRef) {
        try {
            resolvedValue = await (0, resolve_js_1.resolveSecretRefString)(explicitRef, {
                config: params.configForRefResolution,
                env: process.env,
                cache: params.cache,
            });
        }
        catch (err) {
            constants_js_1.log.debug(params.refFailureMessage, {
                profileId: params.profileId,
                provider: params.provider,
                error: (0, errors_js_1.formatErrorMessage)(err),
            });
        }
    }
    return resolvedValue;
}
async function resolveApiKeyForProfile(params) {
    const { cfg, store, profileId } = params;
    const cred = store.profiles[profileId];
    if (!cred) {
        return null;
    }
    if (!isProfileConfigCompatible({
        cfg,
        profileId,
        provider: cred.provider,
        mode: cred.type,
        // Compatibility: treat "oauth" config as compatible with stored token profiles.
        allowOAuthTokenCompatibility: true,
    })) {
        return null;
    }
    const refResolveCache = {};
    const configForRefResolution = cfg ?? (0, config_js_1.loadConfig)();
    const refDefaults = configForRefResolution.secrets?.defaults;
    (0, policy_js_1.assertNoOAuthSecretRefPolicyViolations)({
        store,
        cfg: configForRefResolution,
        profileIds: [profileId],
        context: `auth profile ${profileId}`,
    });
    if (cred.type === "api_key") {
        const key = await resolveProfileSecretString({
            profileId,
            provider: cred.provider,
            value: cred.key,
            valueRef: cred.keyRef,
            refDefaults,
            configForRefResolution,
            cache: refResolveCache,
            inlineFailureMessage: "failed to resolve inline auth profile api_key ref",
            refFailureMessage: "failed to resolve auth profile api_key ref",
        });
        if (!key) {
            return null;
        }
        return buildApiKeyProfileResult({ apiKey: key, provider: cred.provider, email: cred.email });
    }
    if (cred.type === "token") {
        const expiryState = (0, credential_state_js_1.resolveTokenExpiryState)(cred.expires);
        if (expiryState === "expired" || expiryState === "invalid_expires") {
            return null;
        }
        const token = await resolveProfileSecretString({
            profileId,
            provider: cred.provider,
            value: cred.token,
            valueRef: cred.tokenRef,
            refDefaults,
            configForRefResolution,
            cache: refResolveCache,
            inlineFailureMessage: "failed to resolve inline auth profile token ref",
            refFailureMessage: "failed to resolve auth profile token ref",
        });
        if (!token) {
            return null;
        }
        return buildApiKeyProfileResult({ apiKey: token, provider: cred.provider, email: cred.email });
    }
    const oauthCred = adoptNewerMainOAuthCredential({
        store,
        profileId,
        agentDir: params.agentDir,
        cred,
    }) ?? cred;
    const effectiveOAuthCred = (0, effective_oauth_js_1.resolveEffectiveOAuthCredential)({
        profileId,
        credential: oauthCred,
    });
    if ((0, external_cli_sync_js_1.hasUsableOAuthCredential)(effectiveOAuthCred)) {
        return await buildOAuthProfileResult({
            provider: effectiveOAuthCred.provider,
            credentials: effectiveOAuthCred,
            email: effectiveOAuthCred.email,
        });
    }
    try {
        const result = await refreshOAuthTokenWithLock({
            profileId,
            provider: cred.provider,
            agentDir: params.agentDir,
        });
        if (!result) {
            return null;
        }
        return buildApiKeyProfileResult({
            apiKey: result.apiKey,
            provider: cred.provider,
            email: cred.email,
        });
    }
    catch (error) {
        const refreshedStore = (0, store_js_1.loadAuthProfileStoreForSecretsRuntime)(params.agentDir);
        const refreshed = refreshedStore.profiles[profileId];
        if (refreshed?.type === "oauth" && (0, external_cli_sync_js_1.hasUsableOAuthCredential)(refreshed)) {
            return await buildOAuthProfileResult({
                provider: refreshed.provider,
                credentials: refreshed,
                email: refreshed.email ?? cred.email,
            });
        }
        if (isRefreshTokenReusedError(error) &&
            refreshed?.type === "oauth" &&
            refreshed.provider === cred.provider &&
            hasOAuthCredentialChanged(cred, refreshed)) {
            const recovered = await loadFreshStoredOAuthCredential({
                profileId,
                agentDir: params.agentDir,
                provider: cred.provider,
                previous: cred,
                requireChange: true,
            });
            if (recovered) {
                return await buildOAuthProfileResult({
                    provider: recovered.provider,
                    credentials: recovered,
                    email: recovered.email ?? cred.email,
                });
            }
            const retried = await refreshOAuthTokenWithLock({
                profileId,
                provider: cred.provider,
                agentDir: params.agentDir,
            });
            if (retried) {
                return buildApiKeyProfileResult({
                    apiKey: retried.apiKey,
                    provider: cred.provider,
                    email: cred.email,
                });
            }
        }
        const fallbackProfileId = (0, repair_js_1.suggestOAuthProfileIdForLegacyDefault)({
            cfg,
            store: refreshedStore,
            provider: cred.provider,
            legacyProfileId: profileId,
        });
        if (fallbackProfileId && fallbackProfileId !== profileId) {
            try {
                const fallbackResolved = await tryResolveOAuthProfile({
                    cfg,
                    store: refreshedStore,
                    profileId: fallbackProfileId,
                    agentDir: params.agentDir,
                });
                if (fallbackResolved) {
                    return fallbackResolved;
                }
            }
            catch {
                // keep original error
            }
        }
        // Fallback: if this is a secondary agent, try using the main agent's credentials
        if (params.agentDir) {
            try {
                const mainStore = (0, store_js_1.ensureAuthProfileStore)(undefined); // main agent (no agentDir)
                const mainCred = mainStore.profiles[profileId];
                if (mainCred?.type === "oauth" &&
                    mainCred.provider === cred.provider &&
                    (0, external_cli_sync_js_1.hasUsableOAuthCredential)(mainCred) &&
                    // Defense-in-depth identity gate — refuse to inherit credentials
                    // from a different account even under refresh failure. Tolerates
                    // pre-capture credentials but refuses regression/non-overlap.
                    isSafeToCopyOAuthIdentity(cred, mainCred)) {
                    // Main agent has fresh credentials - copy them to this agent and use them
                    refreshedStore.profiles[profileId] = { ...mainCred };
                    (0, store_js_1.saveAuthProfileStore)(refreshedStore, params.agentDir);
                    constants_js_1.log.info("inherited fresh OAuth credentials from main agent", {
                        profileId,
                        agentDir: params.agentDir,
                        expires: new Date(mainCred.expires).toISOString(),
                    });
                    return await buildOAuthProfileResult({
                        provider: mainCred.provider,
                        credentials: mainCred,
                        email: mainCred.email,
                    });
                }
            }
            catch {
                // keep original error if main agent fallback also fails
            }
        }
        const message = extractErrorMessage(error);
        const hint = await (0, doctor_js_1.formatAuthDoctorHint)({
            cfg,
            store: refreshedStore,
            provider: cred.provider,
            profileId,
        });
        throw new Error(`OAuth token refresh failed for ${cred.provider}: ${message}. ` +
            "Please try again or re-authenticate." +
            (hint ? `\n\n${hint}` : ""), { cause: error });
    }
}
