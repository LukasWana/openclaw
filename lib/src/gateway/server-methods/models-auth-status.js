"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.modelsAuthStatusHandlers = exports.MODEL_AUTH_STATUS_NEVER_LOADED = void 0;
exports.invalidateModelAuthStatusCache = invalidateModelAuthStatusCache;
exports.aggregateOAuthStatus = aggregateOAuthStatus;
const agent_paths_js_1 = require("../../agents/agent-paths.js");
const auth_health_js_1 = require("../../agents/auth-health.js");
const auth_profiles_js_1 = require("../../agents/auth-profiles.js");
const provider_id_js_1 = require("../../agents/provider-id.js");
const config_js_1 = require("../../config/config.js");
const types_secrets_js_1 = require("../../config/types.secrets.js");
const provider_usage_load_js_1 = require("../../infra/provider-usage.load.js");
const provider_usage_shared_js_1 = require("../../infra/provider-usage.shared.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const index_js_1 = require("../protocol/index.js");
const ws_log_js_1 = require("../ws-log.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("models-auth-status");
/** The `ts` sentinel the UI uses to distinguish "never loaded" from "load failed". */
exports.MODEL_AUTH_STATUS_NEVER_LOADED = 0;
const CACHE_TTL_MS = 60000;
let cached = null;
/**
 * Invalidate the in-memory cache. Reserved for future gateway-side auth
 * mutation handlers (login, logout, token rotation) so the next read returns
 * fresh data. Today those mutations happen via the CLI and the 60s TTL plus
 * `{refresh: true}` param cover the stale-data window.
 */
function invalidateModelAuthStatusCache() {
    cached = null;
}
function buildExpiry(remainingMs, expiresAt) {
    if (typeof expiresAt !== "number" ||
        !Number.isFinite(expiresAt) ||
        typeof remainingMs !== "number") {
        return undefined;
    }
    return { at: expiresAt, remainingMs, label: (0, auth_health_js_1.formatRemainingShort)(remainingMs) };
}
function providerDisplayName(provider) {
    const usageId = (0, provider_usage_shared_js_1.resolveUsageProviderId)(provider);
    if (usageId && provider_usage_shared_js_1.PROVIDER_LABELS[usageId]) {
        return provider_usage_shared_js_1.PROVIDER_LABELS[usageId];
    }
    return provider;
}
/**
 * Aggregate provider status from OAuth profiles only. `buildAuthHealthSummary`
 * rolls up across both OAuth and token profiles, which mis-reports providers
 * where a healthy OAuth sits alongside an expired/missing bearer token.
 * For the dashboard's OAuth-health signal, token profiles are a separate
 * concern — we want "is OAuth healthy?", not "is every credential healthy?"
 *
 * `expectsOAuth` surfaces the configured-OAuth-but-no-oauth-profile case as
 * `missing` instead of silently falling back to the provider's rollup (which
 * would report `static` if only api_key credentials exist). Without this,
 * switching a provider from api_key to oauth in config but forgetting to
 * login hides behind the residual api_key profile until runtime fails.
 *
 * Exported for direct unit testing of the rollup rules.
 */
function aggregateOAuthStatus(prov, now = Date.now(), expectsOAuth = false) {
    const oauth = prov.profiles.filter((p) => p.type === "oauth");
    if (oauth.length === 0) {
        if (expectsOAuth) {
            return { status: "missing" };
        }
        return { status: prov.status, expiresAt: prov.expiresAt, remainingMs: prov.remainingMs };
    }
    const statuses = new Set(oauth.map((p) => p.status));
    // Priority: expired/missing > expiring > ok > static. Exhaustive — if a
    // new AuthProfileHealthStatus variant is added, the `never` check fires.
    let status;
    if (statuses.has("expired") || statuses.has("missing")) {
        status = "expired";
    }
    else if (statuses.has("expiring")) {
        status = "expiring";
    }
    else if (statuses.has("ok")) {
        status = "ok";
    }
    else if (statuses.has("static")) {
        status = "static";
    }
    else {
        // Compile-time guard: exhaustiveness over AuthProfileHealthStatus. If
        // auth-health ever adds a new variant without updating this rollup,
        // TypeScript will fail the `never` assignment.
        const _exhaustive = Array.from(statuses)[0];
        void _exhaustive;
        status = "static";
    }
    const expirable = oauth
        .map((p) => p.expiresAt)
        .filter((v) => typeof v === "number" && Number.isFinite(v));
    const expiresAt = expirable.length > 0 ? Math.min(...expirable) : undefined;
    const remainingMs = expiresAt !== undefined ? expiresAt - now : undefined;
    return { status, expiresAt, remainingMs };
}
function mapProvider(prov, usageByProvider, expectsOAuthSet) {
    const usageKey = (0, provider_usage_shared_js_1.resolveUsageProviderId)(prov.provider);
    const usage = usageKey ? usageByProvider.get(usageKey) : undefined;
    const rollup = aggregateOAuthStatus(prov, Date.now(), expectsOAuthSet.has(prov.provider));
    return {
        provider: prov.provider,
        displayName: providerDisplayName(prov.provider),
        status: rollup.status,
        expiry: buildExpiry(rollup.remainingMs, rollup.expiresAt),
        profiles: prov.profiles.map((prof) => ({
            profileId: prof.profileId,
            type: prof.type,
            status: prof.status,
            expiry: buildExpiry(prof.remainingMs, prof.expiresAt),
        })),
        usage: usage ? { windows: usage.windows, plan: usage.plan } : undefined,
    };
}
/**
 * Collect provider IDs with refreshable credentials (OAuth or bearer token)
 * so a configured-but-not-logged-in provider surfaces as `missing` rather
 * than being silently absent. API-key and AWS-SDK providers are excluded —
 * their credentials don't expire on a schedule this endpoint can meaningfully
 * monitor, and surfacing them here would flash a red alert on a healthy
 * API-key setup.
 *
 * Providers with `models.providers.<id>.apiKey` set (commonly via a
 * SecretRef env binding) are excluded from the "missing" synthesis even
 * when their `auth` mode is `oauth` or `token` — an env-backed credential
 * is already present, so flagging the dashboard as missing would cry wolf
 * for a working auth path. They can still show up with real status if the
 * profile store has an entry for them.
 */
function resolveConfiguredProviders(cfg) {
    const out = new Set();
    const expectsOAuth = new Set();
    // Providers with a resolvable apiKey (inline or SecretRef pointing at a
    // set env var) are treated as env-backed and skipped from the "missing"
    // synthesis. Captured once up front so both the models.providers scan
    // and the auth.profiles scan apply the escape hatch consistently.
    const envBacked = new Set();
    for (const [id, provider] of Object.entries(cfg.models?.providers ?? {})) {
        const apiKey = provider?.apiKey;
        if (!id || apiKey === undefined || apiKey === null) {
            continue;
        }
        // Treat as env-backed when the credential is currently resolvable:
        // - inline string literal → always resolvable (satisfies auth today)
        // - env SecretRef → check process.env for the referenced id (the only
        //   source we can cheaply verify synchronously on a dashboard read)
        // - file/exec SecretRef → conservatively treat as env-backed; we can't
        //   read files or run commands here without making this a heavy async
        //   path, and the alternative is crying wolf on valid configs
        // A SecretRef pointing at an unset env var falls through to the normal
        // "missing" synthesis so the dashboard surfaces the broken config.
        let resolvable = false;
        if (typeof apiKey === "string" && apiKey.length > 0) {
            resolvable = true;
        }
        else if ((0, types_secrets_js_1.isSecretRef)(apiKey)) {
            if (apiKey.source === "env") {
                const envValue = process.env[apiKey.id];
                resolvable = typeof envValue === "string" && envValue.length > 0;
            }
            else {
                resolvable = true;
            }
        }
        if (resolvable) {
            envBacked.add((0, provider_id_js_1.normalizeProviderId)(id));
        }
    }
    for (const [id, provider] of Object.entries(cfg.models?.providers ?? {})) {
        if (!id) {
            continue;
        }
        // Only include providers whose configured auth mode is refreshable.
        // `undefined` / "api-key" / "aws-sdk" are deliberately skipped.
        const mode = provider?.auth;
        if (mode !== "oauth" && mode !== "token") {
            continue;
        }
        if (envBacked.has((0, provider_id_js_1.normalizeProviderId)(id))) {
            continue;
        }
        out.add(id);
        if (mode === "oauth") {
            // Store normalized id so lookups against `AuthProviderHealth.provider`
            // (which is already normalized by buildAuthHealthSummary) match even
            // when the config uses an alias like `z.ai` that normalizes to `zai`.
            expectsOAuth.add((0, provider_id_js_1.normalizeProviderId)(id));
        }
    }
    // auth.profiles entries explicitly opt into the refreshable set via
    // `mode: oauth | token`. api_key profiles are excluded (no lifecycle).
    for (const profile of Object.values(cfg.auth?.profiles ?? {})) {
        const provider = profile?.provider;
        const mode = profile?.mode;
        if (typeof provider !== "string" ||
            provider.length === 0 ||
            (mode !== "oauth" && mode !== "token")) {
            continue;
        }
        if (envBacked.has((0, provider_id_js_1.normalizeProviderId)(provider))) {
            continue;
        }
        out.add(provider);
        if (mode === "oauth") {
            expectsOAuth.add((0, provider_id_js_1.normalizeProviderId)(provider));
        }
    }
    return { providers: Array.from(out), expectsOAuth };
}
exports.modelsAuthStatusHandlers = {
    "models.authStatus": async ({ params, respond }) => {
        const now = Date.now();
        const bypassCache = Boolean(params?.refresh);
        if (!bypassCache && cached && now - cached.ts < CACHE_TTL_MS) {
            respond(true, cached.result, undefined, { cached: true });
            return;
        }
        try {
            const cfg = (0, config_js_1.loadConfig)();
            const agentDir = (0, agent_paths_js_1.resolveOpenClawAgentDir)();
            const store = (0, auth_profiles_js_1.ensureAuthProfileStore)(agentDir);
            const configured = resolveConfiguredProviders(cfg);
            const authHealth = (0, auth_health_js_1.buildAuthHealthSummary)({
                store,
                cfg,
                providers: configured.providers.length > 0 ? configured.providers : undefined,
            });
            // Usage queries only for refreshable credentials.
            const usageProviderIds = [
                ...new Set(authHealth.profiles
                    .filter((p) => p.type === "oauth" || p.type === "token")
                    .map((p) => (0, provider_usage_shared_js_1.resolveUsageProviderId)(p.provider))
                    .filter((id) => Boolean(id))),
            ];
            const usageByProvider = new Map();
            if (usageProviderIds.length > 0) {
                try {
                    const usage = await (0, provider_usage_load_js_1.loadProviderUsageSummary)({
                        providers: usageProviderIds,
                        agentDir,
                        timeoutMs: 3500,
                    });
                    for (const snap of usage.providers) {
                        usageByProvider.set(snap.provider, { windows: snap.windows, plan: snap.plan });
                    }
                }
                catch (err) {
                    // Usage data is auxiliary — failing here must not block auth status,
                    // but log at debug so a silently-broken usage endpoint is still
                    // diagnosable in gateway logs.
                    log.debug(`usage enrichment failed (auth status still returned): providers=${usageProviderIds.join(",")} error=${(0, ws_log_js_1.formatForLog)(err)}`);
                }
            }
            const providers = authHealth.providers.map((prov) => mapProvider(prov, usageByProvider, configured.expectsOAuth));
            const result = { ts: now, providers };
            cached = { ts: now, result };
            respond(true, result, undefined);
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, (0, ws_log_js_1.formatForLog)(err)));
        }
    },
};
