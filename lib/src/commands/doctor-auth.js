"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.maybeRepairLegacyOAuthProfileIds = void 0;
exports.noteLegacyCodexProviderOverride = noteLegacyCodexProviderOverride;
exports.resolveUnusableProfileHint = resolveUnusableProfileHint;
exports.formatOAuthRefreshFailureDoctorLine = formatOAuthRefreshFailureDoctorLine;
exports.resolveAuthIssueHint = resolveAuthIssueHint;
exports.noteAuthProfileHealth = noteAuthProfileHealth;
const auth_health_js_1 = require("../agents/auth-health.js");
const auth_profiles_js_1 = require("../agents/auth-profiles.js");
const doctor_js_1 = require("../agents/auth-profiles/doctor.js");
const oauth_refresh_failure_js_1 = require("../agents/auth-profiles/oauth-refresh-failure.js");
const errors_js_1 = require("../infra/errors.js");
const note_js_1 = require("../terminal/note.js");
const utils_js_1 = require("../utils.js");
const provider_auth_guidance_js_1 = require("./provider-auth-guidance.js");
var doctor_auth_legacy_oauth_js_1 = require("./doctor-auth-legacy-oauth.js");
Object.defineProperty(exports, "maybeRepairLegacyOAuthProfileIds", { enumerable: true, get: function () { return doctor_auth_legacy_oauth_js_1.maybeRepairLegacyOAuthProfileIds; } });
const CODEX_PROVIDER_ID = "openai-codex";
const CODEX_OAUTH_WARNING_TITLE = "Codex OAuth";
const OPENAI_BASE_URL = "https://api.openai.com/v1";
const LEGACY_CODEX_APIS = new Set(["openai-responses", "openai-completions"]);
function hasConfiguredCodexOAuthProfile(cfg) {
    return Object.values(cfg.auth?.profiles ?? {}).some((profile) => profile.provider === CODEX_PROVIDER_ID && profile.mode === "oauth");
}
function hasStoredCodexOAuthProfile() {
    const store = (0, auth_profiles_js_1.ensureAuthProfileStore)(undefined, { allowKeychainPrompt: false });
    return Object.values(store.profiles).some((profile) => profile.provider === CODEX_PROVIDER_ID && profile.type === "oauth");
}
function normalizeCodexOverrideBaseUrl(baseUrl) {
    if (typeof baseUrl !== "string") {
        return undefined;
    }
    return baseUrl.trim().replace(/\/+$/, "");
}
function isLegacyCodexTransportShape(value, inheritedBaseUrl) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return false;
    }
    const api = typeof value.api === "string" ? value.api : undefined;
    if (!api || !LEGACY_CODEX_APIS.has(api)) {
        return false;
    }
    const baseUrl = normalizeCodexOverrideBaseUrl(value.baseUrl ?? inheritedBaseUrl);
    return !baseUrl || baseUrl === OPENAI_BASE_URL;
}
function hasLegacyCodexTransportOverride(providerOverride) {
    if (!(0, utils_js_1.isRecord)(providerOverride)) {
        return false;
    }
    if (isLegacyCodexTransportShape(providerOverride)) {
        return true;
    }
    const models = providerOverride.models;
    if (!Array.isArray(models)) {
        return false;
    }
    return models.some((model) => isLegacyCodexTransportShape(model, providerOverride.baseUrl));
}
function buildCodexProviderOverrideWarning(providerOverride) {
    const lines = [
        `- models.providers.${CODEX_PROVIDER_ID} contains a legacy transport override while Codex OAuth is configured.`,
        "- Older OpenAI transport settings can shadow the built-in Codex OAuth provider path.",
    ];
    if ((0, utils_js_1.isRecord)(providerOverride)) {
        const record = providerOverride;
        if (typeof record.api === "string") {
            lines.push(`- models.providers.${CODEX_PROVIDER_ID}.api=${record.api}`);
        }
        if (typeof record.baseUrl === "string") {
            lines.push(`- models.providers.${CODEX_PROVIDER_ID}.baseUrl=${record.baseUrl}`);
        }
    }
    lines.push(`- Remove or rewrite the legacy transport override to restore the built-in Codex OAuth provider path after recent fixes.`);
    lines.push("- Custom proxies and header-only overrides can stay; this warning only targets old OpenAI transport settings.");
    return lines.join("\n");
}
function noteLegacyCodexProviderOverride(cfg) {
    const providerOverride = cfg.models?.providers?.[CODEX_PROVIDER_ID];
    if (!providerOverride) {
        return;
    }
    if (!hasLegacyCodexTransportOverride(providerOverride)) {
        return;
    }
    if (!hasConfiguredCodexOAuthProfile(cfg) && !hasStoredCodexOAuthProfile()) {
        return;
    }
    (0, note_js_1.note)(buildCodexProviderOverrideWarning(providerOverride), CODEX_OAUTH_WARNING_TITLE);
}
function resolveUnusableProfileHint(params) {
    if (params.kind === "disabled") {
        if (params.reason === "billing") {
            return "Top up credits (provider billing) or switch provider.";
        }
        if (params.reason === "auth_permanent" || params.reason === "auth") {
            return "Refresh or replace credentials, then retry.";
        }
    }
    return "Wait for cooldown or switch provider.";
}
function formatOAuthRefreshFailureReason(reason) {
    switch (reason) {
        case "refresh_token_reused":
            return "refresh_token_reused";
        case "invalid_grant":
            return "invalid_grant";
        case "sign_in_again":
            return "sign in again";
        case "invalid_refresh_token":
            return "invalid refresh token";
        case "revoked":
            return "revoked";
        default:
            return "refresh failed";
    }
}
function formatOAuthRefreshFailureDoctorLine(params) {
    const classified = (0, oauth_refresh_failure_js_1.classifyOAuthRefreshFailure)(params.message);
    if (!classified) {
        return null;
    }
    const provider = classified.provider ?? params.provider;
    const command = (0, oauth_refresh_failure_js_1.buildOAuthRefreshFailureLoginCommand)(provider);
    if (classified.reason) {
        return `- ${params.profileId}: re-auth required [${formatOAuthRefreshFailureReason(classified.reason)}] — Run \`${command}\`.`;
    }
    return `- ${params.profileId}: OAuth refresh failed — Try again; if this persists, run \`${command}\`.`;
}
async function resolveAuthIssueHint(issue, cfg, store) {
    if (issue.reasonCode === "invalid_expires") {
        return "Invalid token expires metadata. Set a future Unix ms timestamp or remove expires.";
    }
    const providerHint = await (0, doctor_js_1.formatAuthDoctorHint)({
        cfg,
        store,
        provider: issue.provider,
        profileId: issue.profileId,
    });
    if (providerHint.trim()) {
        return providerHint;
    }
    return (0, provider_auth_guidance_js_1.buildProviderAuthRecoveryHint)({
        provider: issue.provider,
    }).replace(/^Run /, "Re-auth via ");
}
async function formatAuthIssueLine(issue, cfg, store) {
    const remaining = issue.remainingMs !== undefined ? ` (${(0, auth_health_js_1.formatRemainingShort)(issue.remainingMs)})` : "";
    const hint = await resolveAuthIssueHint(issue, cfg, store);
    const reason = issue.reasonCode ? ` [${issue.reasonCode}]` : "";
    return `- ${issue.profileId}: ${issue.status}${reason}${remaining}${hint ? ` — ${hint}` : ""}`;
}
async function noteAuthProfileHealth(params) {
    const store = (0, auth_profiles_js_1.ensureAuthProfileStore)(undefined, {
        allowKeychainPrompt: params.allowKeychainPrompt,
    });
    const unusable = (() => {
        const now = Date.now();
        const out = [];
        for (const profileId of Object.keys(store.usageStats ?? {})) {
            const until = (0, auth_profiles_js_1.resolveProfileUnusableUntilForDisplay)(store, profileId);
            if (!until || now >= until) {
                continue;
            }
            const stats = store.usageStats?.[profileId];
            const remaining = (0, auth_health_js_1.formatRemainingShort)(until - now);
            const disabledActive = typeof stats?.disabledUntil === "number" && now < stats.disabledUntil;
            const kind = disabledActive
                ? `disabled${stats.disabledReason ? `:${stats.disabledReason}` : ""}`
                : "cooldown";
            const hint = resolveUnusableProfileHint({
                kind: disabledActive ? "disabled" : "cooldown",
                reason: stats?.disabledReason,
            });
            out.push(`- ${profileId}: ${kind} (${remaining})${hint ? ` — ${hint}` : ""}`);
        }
        return out;
    })();
    if (unusable.length > 0) {
        (0, note_js_1.note)(unusable.join("\n"), "Auth profile cooldowns");
    }
    let summary = (0, auth_health_js_1.buildAuthHealthSummary)({
        store,
        cfg: params.cfg,
        warnAfterMs: auth_health_js_1.DEFAULT_OAUTH_WARN_MS,
    });
    const findIssues = () => summary.profiles.filter((profile) => (profile.type === "oauth" || profile.type === "token") &&
        (profile.status === "expired" ||
            profile.status === "expiring" ||
            profile.status === "missing"));
    let issues = findIssues();
    if (issues.length === 0) {
        return;
    }
    const shouldRefresh = await params.prompter.confirmAutoFix({
        message: "Refresh expiring OAuth tokens now? (static tokens need re-auth)",
        initialValue: true,
    });
    if (shouldRefresh) {
        const refreshTargets = issues.filter((issue) => issue.type === "oauth" && ["expired", "expiring", "missing"].includes(issue.status));
        const errors = [];
        for (const profile of refreshTargets) {
            try {
                await (0, auth_profiles_js_1.resolveApiKeyForProfile)({
                    cfg: params.cfg,
                    store,
                    profileId: profile.profileId,
                });
            }
            catch (err) {
                const message = (0, errors_js_1.formatErrorMessage)(err);
                errors.push(formatOAuthRefreshFailureDoctorLine({
                    profileId: profile.profileId,
                    provider: profile.provider,
                    message,
                }) ?? `- ${profile.profileId}: ${message}`);
            }
        }
        if (errors.length > 0) {
            (0, note_js_1.note)(errors.join("\n"), "OAuth refresh errors");
        }
        summary = (0, auth_health_js_1.buildAuthHealthSummary)({
            store: (0, auth_profiles_js_1.ensureAuthProfileStore)(undefined, {
                allowKeychainPrompt: false,
            }),
            cfg: params.cfg,
            warnAfterMs: auth_health_js_1.DEFAULT_OAUTH_WARN_MS,
        });
        issues = findIssues();
    }
    if (issues.length > 0) {
        const issueLines = await Promise.all(issues.map((issue) => formatAuthIssueLine({
            profileId: issue.profileId,
            provider: issue.provider,
            status: issue.status,
            reasonCode: issue.reasonCode,
            remainingMs: issue.remainingMs,
        }, params.cfg, store)));
        (0, note_js_1.note)(issueLines.join("\n"), "Model auth");
    }
}
