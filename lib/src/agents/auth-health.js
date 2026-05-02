"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_OAUTH_WARN_MS = void 0;
exports.resolveAuthProfileSource = resolveAuthProfileSource;
exports.formatRemainingShort = formatRemainingShort;
exports.buildAuthHealthSummary = buildAuthHealthSummary;
const credential_state_js_1 = require("./auth-profiles/credential-state.js");
const display_js_1 = require("./auth-profiles/display.js");
const effective_oauth_js_1 = require("./auth-profiles/effective-oauth.js");
const provider_id_js_1 = require("./provider-id.js");
exports.DEFAULT_OAUTH_WARN_MS = 24 * 60 * 60 * 1000;
function resolveAuthProfileSource(_profileId) {
    return "store";
}
function formatRemainingShort(remainingMs, opts) {
    if (remainingMs === undefined || Number.isNaN(remainingMs)) {
        return "unknown";
    }
    if (remainingMs <= 0) {
        return "0m";
    }
    const roundedMinutes = Math.round(remainingMs / 60000);
    if (roundedMinutes < 1) {
        return opts?.underMinuteLabel ?? "1m";
    }
    const minutes = roundedMinutes;
    if (minutes < 60) {
        return `${minutes}m`;
    }
    const hours = Math.round(minutes / 60);
    if (hours < 48) {
        return `${hours}h`;
    }
    const days = Math.round(hours / 24);
    return `${days}d`;
}
function resolveOAuthStatus(expiresAt, now, warnAfterMs) {
    if (!expiresAt || !Number.isFinite(expiresAt) || expiresAt <= 0) {
        return { status: "missing" };
    }
    const remainingMs = expiresAt - now;
    if (remainingMs <= 0) {
        return { status: "expired", remainingMs };
    }
    if (remainingMs <= warnAfterMs) {
        return { status: "expiring", remainingMs };
    }
    return { status: "ok", remainingMs };
}
function buildProfileHealth(params) {
    const { profileId, credential, store, cfg, now, warnAfterMs } = params;
    const label = (0, display_js_1.resolveAuthProfileDisplayLabel)({ cfg, store, profileId });
    const source = resolveAuthProfileSource(profileId);
    const provider = (0, provider_id_js_1.normalizeProviderId)(credential.provider);
    if (credential.type === "api_key") {
        return {
            profileId,
            provider,
            type: "api_key",
            status: "static",
            source,
            label,
        };
    }
    if (credential.type === "token") {
        const eligibility = (0, credential_state_js_1.evaluateStoredCredentialEligibility)({
            credential,
            now,
        });
        if (!eligibility.eligible) {
            const status = eligibility.reasonCode === "expired" ? "expired" : "missing";
            return {
                profileId,
                provider,
                type: "token",
                status,
                reasonCode: eligibility.reasonCode,
                source,
                label,
            };
        }
        const expiryState = (0, credential_state_js_1.resolveTokenExpiryState)(credential.expires, now);
        const expiresAt = expiryState === "valid" ? credential.expires : undefined;
        if (!expiresAt) {
            return {
                profileId,
                provider,
                type: "token",
                status: "static",
                source,
                label,
            };
        }
        const { status, remainingMs } = resolveOAuthStatus(expiresAt, now, warnAfterMs);
        return {
            profileId,
            provider,
            type: "token",
            status,
            reasonCode: status === "expired" ? "expired" : undefined,
            expiresAt,
            remainingMs,
            source,
            label,
        };
    }
    const effectiveCredential = (0, effective_oauth_js_1.resolveEffectiveOAuthCredential)({
        profileId,
        credential,
    });
    const { status: rawStatus, remainingMs } = resolveOAuthStatus(effectiveCredential.expires, now, warnAfterMs);
    return {
        profileId,
        provider,
        type: "oauth",
        status: rawStatus,
        expiresAt: effectiveCredential.expires,
        remainingMs,
        source,
        label,
    };
}
function buildAuthHealthSummary(params) {
    const now = Date.now();
    const warnAfterMs = params.warnAfterMs ?? exports.DEFAULT_OAUTH_WARN_MS;
    const providerFilter = params.providers
        ? new Set(params.providers.map((p) => (0, provider_id_js_1.normalizeProviderId)(p)).filter(Boolean))
        : null;
    const profiles = Object.entries(params.store.profiles)
        .filter(([_, cred]) => providerFilter ? providerFilter.has((0, provider_id_js_1.normalizeProviderId)(cred.provider)) : true)
        .map(([profileId, credential]) => buildProfileHealth({
        profileId,
        credential,
        store: params.store,
        cfg: params.cfg,
        now,
        warnAfterMs,
    }))
        .toSorted((a, b) => {
        if (a.provider !== b.provider) {
            return a.provider.localeCompare(b.provider);
        }
        return a.profileId.localeCompare(b.profileId);
    });
    const providersMap = new Map();
    for (const profile of profiles) {
        const existing = providersMap.get(profile.provider);
        if (!existing) {
            providersMap.set(profile.provider, {
                provider: profile.provider,
                status: "missing",
                profiles: [profile],
            });
        }
        else {
            existing.profiles.push(profile);
        }
    }
    if (providerFilter) {
        for (const provider of providerFilter) {
            if (!providersMap.has(provider)) {
                providersMap.set(provider, {
                    provider,
                    status: "missing",
                    profiles: [],
                });
            }
        }
    }
    for (const provider of providersMap.values()) {
        if (provider.profiles.length === 0) {
            provider.status = "missing";
            continue;
        }
        const oauthProfiles = provider.profiles.filter((p) => p.type === "oauth");
        const tokenProfiles = provider.profiles.filter((p) => p.type === "token");
        const apiKeyProfiles = provider.profiles.filter((p) => p.type === "api_key");
        const expirable = [...oauthProfiles, ...tokenProfiles];
        if (expirable.length === 0) {
            provider.status = apiKeyProfiles.length > 0 ? "static" : "missing";
            continue;
        }
        const expiryCandidates = expirable
            .map((p) => p.expiresAt)
            .filter((v) => typeof v === "number" && Number.isFinite(v));
        if (expiryCandidates.length > 0) {
            provider.expiresAt = Math.min(...expiryCandidates);
            provider.remainingMs = provider.expiresAt - now;
        }
        const statuses = new Set(expirable.map((p) => p.status));
        if (statuses.has("expired") || statuses.has("missing")) {
            provider.status = "expired";
        }
        else if (statuses.has("expiring")) {
            provider.status = "expiring";
        }
        else {
            provider.status = "ok";
        }
    }
    const providers = Array.from(providersMap.values()).toSorted((a, b) => a.provider.localeCompare(b.provider));
    return { now, warnAfterMs, profiles, providers };
}
