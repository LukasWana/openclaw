"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveDefaultChannelAccountContext = resolveDefaultChannelAccountContext;
const helpers_js_1 = require("../channels/plugins/helpers.js");
const read_only_account_inspect_js_1 = require("../channels/read-only-account-inspect.js");
const errors_js_1 = require("../infra/errors.js");
const utils_js_1 = require("../utils.js");
function getBooleanField(value, key) {
    const record = (0, utils_js_1.isRecord)(value) ? value : null;
    if (!record) {
        return undefined;
    }
    return typeof record[key] === "boolean" ? record[key] : undefined;
}
function formatContextDiagnostic(params) {
    const prefix = params.commandName ? `${params.commandName}: ` : "";
    return `${prefix}channels.${params.pluginId}.accounts.${params.accountId}: ${params.message}`;
}
async function resolveDefaultChannelAccountContext(plugin, cfg, options) {
    const mode = options?.mode ?? "strict";
    const accountIds = plugin.config.listAccountIds(cfg);
    const defaultAccountId = (0, helpers_js_1.resolveChannelDefaultAccountId)({
        plugin,
        cfg,
        accountIds,
    });
    if (mode === "strict") {
        const account = plugin.config.resolveAccount(cfg, defaultAccountId);
        const enabled = plugin.config.isEnabled ? plugin.config.isEnabled(account, cfg) : true;
        const configured = plugin.config.isConfigured
            ? await plugin.config.isConfigured(account, cfg)
            : true;
        return {
            accountIds,
            defaultAccountId,
            account,
            enabled,
            configured,
            diagnostics: [],
            degraded: false,
        };
    }
    const diagnostics = [];
    let degraded = false;
    const inspected = plugin.config.inspectAccount?.(cfg, defaultAccountId) ??
        (await (0, read_only_account_inspect_js_1.inspectReadOnlyChannelAccount)({
            channelId: plugin.id,
            cfg,
            accountId: defaultAccountId,
        }));
    let account = inspected;
    if (!account) {
        try {
            account = plugin.config.resolveAccount(cfg, defaultAccountId);
        }
        catch (error) {
            degraded = true;
            diagnostics.push(formatContextDiagnostic({
                commandName: options?.commandName,
                pluginId: plugin.id,
                accountId: defaultAccountId,
                message: `failed to resolve account (${(0, errors_js_1.formatErrorMessage)(error)}); skipping read-only checks.`,
            }));
            return {
                accountIds,
                defaultAccountId,
                account: {},
                enabled: false,
                configured: false,
                diagnostics,
                degraded,
            };
        }
    }
    else {
        degraded = true;
    }
    const inspectEnabled = getBooleanField(account, "enabled");
    let enabled = inspectEnabled ?? true;
    if (inspectEnabled === undefined && plugin.config.isEnabled) {
        try {
            enabled = plugin.config.isEnabled(account, cfg);
        }
        catch (error) {
            degraded = true;
            enabled = false;
            diagnostics.push(formatContextDiagnostic({
                commandName: options?.commandName,
                pluginId: plugin.id,
                accountId: defaultAccountId,
                message: `failed to evaluate enabled state (${(0, errors_js_1.formatErrorMessage)(error)}); treating as disabled.`,
            }));
        }
    }
    const inspectConfigured = getBooleanField(account, "configured");
    let configured = inspectConfigured ?? true;
    if (inspectConfigured === undefined && plugin.config.isConfigured) {
        try {
            configured = await plugin.config.isConfigured(account, cfg);
        }
        catch (error) {
            degraded = true;
            configured = false;
            diagnostics.push(formatContextDiagnostic({
                commandName: options?.commandName,
                pluginId: plugin.id,
                accountId: defaultAccountId,
                message: `failed to evaluate configured state (${(0, errors_js_1.formatErrorMessage)(error)}); treating as unconfigured.`,
            }));
        }
    }
    return {
        accountIds,
        defaultAccountId,
        account,
        enabled,
        configured,
        diagnostics,
        degraded,
    };
}
