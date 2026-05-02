"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateTelegramWebhookSecretRequirements = validateTelegramWebhookSecretRequirements;
exports.validateSlackSigningSecretRequirements = validateSlackSigningSecretRequirements;
const zod_1 = require("zod");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const types_secrets_js_1 = require("./types.secrets.js");
function forEachEnabledAccount(accounts, run) {
    if (!accounts) {
        return;
    }
    for (const [accountId, account] of Object.entries(accounts)) {
        if (!account || account.enabled === false) {
            continue;
        }
        run(accountId, account);
    }
}
function validateTelegramWebhookSecretRequirements(value, ctx) {
    const baseWebhookUrl = (0, string_coerce_js_1.normalizeOptionalString)(value.webhookUrl) ?? "";
    const hasBaseWebhookSecret = (0, types_secrets_js_1.hasConfiguredSecretInput)(value.webhookSecret);
    if (baseWebhookUrl && !hasBaseWebhookSecret) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message: "channels.telegram.webhookUrl requires channels.telegram.webhookSecret",
            path: ["webhookSecret"],
        });
    }
    forEachEnabledAccount(value.accounts, (accountId, account) => {
        const accountWebhookUrl = (0, string_coerce_js_1.normalizeOptionalString)(account.webhookUrl) ?? "";
        if (!accountWebhookUrl) {
            return;
        }
        const hasAccountSecret = (0, types_secrets_js_1.hasConfiguredSecretInput)(account.webhookSecret);
        if (!hasAccountSecret && !hasBaseWebhookSecret) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                message: "channels.telegram.accounts.*.webhookUrl requires channels.telegram.webhookSecret or channels.telegram.accounts.*.webhookSecret",
                path: ["accounts", accountId, "webhookSecret"],
            });
        }
    });
}
function validateSlackSigningSecretRequirements(value, ctx) {
    const baseMode = value.mode === "http" || value.mode === "socket" ? value.mode : "socket";
    if (baseMode === "http" && !(0, types_secrets_js_1.hasConfiguredSecretInput)(value.signingSecret)) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message: 'channels.slack.mode="http" requires channels.slack.signingSecret',
            path: ["signingSecret"],
        });
    }
    forEachEnabledAccount(value.accounts, (accountId, account) => {
        const accountMode = account.mode === "http" || account.mode === "socket" ? account.mode : baseMode;
        if (accountMode !== "http") {
            return;
        }
        const accountSecret = account.signingSecret ?? value.signingSecret;
        if (!(0, types_secrets_js_1.hasConfiguredSecretInput)(accountSecret)) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                message: 'channels.slack.accounts.*.mode="http" requires channels.slack.signingSecret or channels.slack.accounts.*.signingSecret',
                path: ["accounts", accountId, "signingSecret"],
            });
        }
    });
}
