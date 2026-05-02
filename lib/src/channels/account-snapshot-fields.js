"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveConfiguredFromCredentialStatuses = resolveConfiguredFromCredentialStatuses;
exports.resolveConfiguredFromRequiredCredentialStatuses = resolveConfiguredFromRequiredCredentialStatuses;
exports.hasConfiguredUnavailableCredentialStatus = hasConfiguredUnavailableCredentialStatus;
exports.hasResolvedCredentialValue = hasResolvedCredentialValue;
exports.projectCredentialSnapshotFields = projectCredentialSnapshotFields;
exports.projectSafeChannelAccountSnapshotFields = projectSafeChannelAccountSnapshotFields;
const url_userinfo_js_1 = require("../shared/net/url-userinfo.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
// Read-only status commands project a safe subset of account fields into snapshots
// so renderers can preserve "configured but unavailable" state without touching
// strict runtime-only credential helpers.
const CREDENTIAL_STATUS_KEYS = [
    "tokenStatus",
    "botTokenStatus",
    "appTokenStatus",
    "signingSecretStatus",
    "userTokenStatus",
];
function readBoolean(record, key) {
    return typeof record[key] === "boolean" ? record[key] : undefined;
}
function readNumber(record, key) {
    const value = record[key];
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function readStringArray(record, key) {
    const value = record[key];
    if (!Array.isArray(value)) {
        return undefined;
    }
    const normalized = value
        .map((entry) => (typeof entry === "string" || typeof entry === "number" ? String(entry) : ""))
        .map((entry) => entry.trim())
        .filter(Boolean);
    return normalized.length > 0 ? normalized : undefined;
}
function readCredentialStatus(record, key) {
    const value = record[key];
    return value === "available" || value === "configured_unavailable" || value === "missing"
        ? value
        : undefined;
}
function resolveConfiguredFromCredentialStatuses(account) {
    const record = (0, utils_js_1.isRecord)(account) ? account : null;
    if (!record) {
        return undefined;
    }
    let sawCredentialStatus = false;
    for (const key of CREDENTIAL_STATUS_KEYS) {
        const status = readCredentialStatus(record, key);
        if (!status) {
            continue;
        }
        sawCredentialStatus = true;
        if (status !== "missing") {
            return true;
        }
    }
    return sawCredentialStatus ? false : undefined;
}
function resolveConfiguredFromRequiredCredentialStatuses(account, requiredKeys) {
    const record = (0, utils_js_1.isRecord)(account) ? account : null;
    if (!record) {
        return undefined;
    }
    let sawCredentialStatus = false;
    for (const key of requiredKeys) {
        const status = readCredentialStatus(record, key);
        if (!status) {
            continue;
        }
        sawCredentialStatus = true;
        if (status === "missing") {
            return false;
        }
    }
    return sawCredentialStatus ? true : undefined;
}
function hasConfiguredUnavailableCredentialStatus(account) {
    const record = (0, utils_js_1.isRecord)(account) ? account : null;
    if (!record) {
        return false;
    }
    return CREDENTIAL_STATUS_KEYS.some((key) => readCredentialStatus(record, key) === "configured_unavailable");
}
function hasResolvedCredentialValue(account) {
    const record = (0, utils_js_1.isRecord)(account) ? account : null;
    if (!record) {
        return false;
    }
    return (["token", "botToken", "appToken", "signingSecret", "userToken"].some((key) => {
        return (0, string_coerce_js_1.normalizeOptionalString)(record[key]) !== undefined;
    }) || CREDENTIAL_STATUS_KEYS.some((key) => readCredentialStatus(record, key) === "available"));
}
function projectCredentialSnapshotFields(account) {
    const record = (0, utils_js_1.isRecord)(account) ? account : null;
    if (!record) {
        return {};
    }
    const tokenSource = (0, string_coerce_js_1.normalizeOptionalString)(record.tokenSource);
    const botTokenSource = (0, string_coerce_js_1.normalizeOptionalString)(record.botTokenSource);
    const appTokenSource = (0, string_coerce_js_1.normalizeOptionalString)(record.appTokenSource);
    const signingSecretSource = (0, string_coerce_js_1.normalizeOptionalString)(record.signingSecretSource);
    return {
        ...(tokenSource ? { tokenSource } : {}),
        ...(botTokenSource ? { botTokenSource } : {}),
        ...(appTokenSource ? { appTokenSource } : {}),
        ...(signingSecretSource ? { signingSecretSource } : {}),
        ...(readCredentialStatus(record, "tokenStatus")
            ? { tokenStatus: readCredentialStatus(record, "tokenStatus") }
            : {}),
        ...(readCredentialStatus(record, "botTokenStatus")
            ? { botTokenStatus: readCredentialStatus(record, "botTokenStatus") }
            : {}),
        ...(readCredentialStatus(record, "appTokenStatus")
            ? { appTokenStatus: readCredentialStatus(record, "appTokenStatus") }
            : {}),
        ...(readCredentialStatus(record, "signingSecretStatus")
            ? { signingSecretStatus: readCredentialStatus(record, "signingSecretStatus") }
            : {}),
        ...(readCredentialStatus(record, "userTokenStatus")
            ? { userTokenStatus: readCredentialStatus(record, "userTokenStatus") }
            : {}),
    };
}
function projectSafeChannelAccountSnapshotFields(account) {
    const record = (0, utils_js_1.isRecord)(account) ? account : null;
    if (!record) {
        return {};
    }
    const name = (0, string_coerce_js_1.normalizeOptionalString)(record.name);
    const healthState = (0, string_coerce_js_1.normalizeOptionalString)(record.healthState);
    const mode = (0, string_coerce_js_1.normalizeOptionalString)(record.mode);
    const dmPolicy = (0, string_coerce_js_1.normalizeOptionalString)(record.dmPolicy);
    const baseUrl = (0, string_coerce_js_1.normalizeOptionalString)(record.baseUrl);
    const cliPath = (0, string_coerce_js_1.normalizeOptionalString)(record.cliPath);
    const dbPath = (0, string_coerce_js_1.normalizeOptionalString)(record.dbPath);
    return {
        ...(name ? { name } : {}),
        ...(readBoolean(record, "linked") !== undefined
            ? { linked: readBoolean(record, "linked") }
            : {}),
        ...(readBoolean(record, "running") !== undefined
            ? { running: readBoolean(record, "running") }
            : {}),
        ...(readBoolean(record, "connected") !== undefined
            ? { connected: readBoolean(record, "connected") }
            : {}),
        ...(readNumber(record, "reconnectAttempts") !== undefined
            ? { reconnectAttempts: readNumber(record, "reconnectAttempts") }
            : {}),
        ...(readNumber(record, "lastInboundAt") !== undefined
            ? { lastInboundAt: readNumber(record, "lastInboundAt") }
            : {}),
        ...(healthState ? { healthState } : {}),
        ...(mode ? { mode } : {}),
        ...(dmPolicy ? { dmPolicy } : {}),
        ...(readStringArray(record, "allowFrom")
            ? { allowFrom: readStringArray(record, "allowFrom") }
            : {}),
        ...projectCredentialSnapshotFields(account),
        ...(baseUrl ? { baseUrl: (0, url_userinfo_js_1.stripUrlUserInfo)(baseUrl) } : {}),
        ...(readBoolean(record, "allowUnmentionedGroups") !== undefined
            ? { allowUnmentionedGroups: readBoolean(record, "allowUnmentionedGroups") }
            : {}),
        ...(cliPath ? { cliPath } : {}),
        ...(dbPath ? { dbPath } : {}),
        ...(readNumber(record, "port") !== undefined ? { port: readNumber(record, "port") } : {}),
    };
}
