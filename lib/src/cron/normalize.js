"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeCronJobInput = normalizeCronJobInput;
exports.normalizeCronJobCreate = normalizeCronJobCreate;
exports.normalizeCronJobPatch = normalizeCronJobPatch;
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const delivery_field_schemas_js_1 = require("./delivery-field-schemas.js");
const parse_js_1 = require("./parse.js");
const normalize_js_1 = require("./service/normalize.js");
const session_target_js_1 = require("./session-target.js");
const stagger_js_1 = require("./stagger.js");
const DEFAULT_OPTIONS = {
    applyDefaults: false,
};
function hasTrimmedStringValue(value) {
    return (0, delivery_field_schemas_js_1.parseOptionalField)(delivery_field_schemas_js_1.TrimmedNonEmptyStringFieldSchema, value) !== undefined;
}
function hasAgentTurnPayloadHint(payload) {
    return (hasTrimmedStringValue(payload.model) ||
        normalizeTrimmedStringArray(payload.fallbacks) !== undefined ||
        normalizeTrimmedStringArray(payload.toolsAllow, { allowNull: true }) !== undefined ||
        hasTrimmedStringValue(payload.thinking) ||
        typeof payload.timeoutSeconds === "number" ||
        typeof payload.lightContext === "boolean" ||
        typeof payload.allowUnsafeExternalContent === "boolean");
}
function normalizeTrimmedStringArray(value, options) {
    if (Array.isArray(value)) {
        const normalized = value
            .map((entry) => (0, string_coerce_js_1.normalizeOptionalString)(entry))
            .filter((entry) => Boolean(entry));
        if (normalized.length === 0 && value.length > 0) {
            return undefined;
        }
        return normalized;
    }
    if (options?.allowNull && value === null) {
        return null;
    }
    return undefined;
}
function coerceSchedule(schedule) {
    const next = { ...schedule };
    const rawKind = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(schedule.kind);
    const kind = rawKind === "at" || rawKind === "every" || rawKind === "cron" ? rawKind : undefined;
    const exprRaw = (0, string_coerce_js_1.normalizeOptionalString)(schedule.expr) ?? "";
    const legacyCronRaw = (0, string_coerce_js_1.normalizeOptionalString)(schedule.cron) ?? "";
    const normalizedExpr = exprRaw || legacyCronRaw;
    const atMsRaw = schedule.atMs;
    const atRaw = schedule.at;
    const atString = (0, string_coerce_js_1.normalizeOptionalString)(atRaw) ?? "";
    const parsedAtMs = typeof atMsRaw === "number"
        ? atMsRaw
        : typeof atMsRaw === "string"
            ? (0, parse_js_1.parseAbsoluteTimeMs)(atMsRaw)
            : atString
                ? (0, parse_js_1.parseAbsoluteTimeMs)(atString)
                : null;
    if (kind) {
        next.kind = kind;
    }
    else {
        if (typeof schedule.atMs === "number" ||
            typeof schedule.at === "string" ||
            typeof schedule.atMs === "string") {
            next.kind = "at";
        }
        else if (typeof schedule.everyMs === "number") {
            next.kind = "every";
        }
        else if (normalizedExpr) {
            next.kind = "cron";
        }
    }
    if (atString) {
        next.at = parsedAtMs !== null ? new Date(parsedAtMs).toISOString() : atString;
    }
    else if (parsedAtMs !== null) {
        next.at = new Date(parsedAtMs).toISOString();
    }
    if ("atMs" in next) {
        delete next.atMs;
    }
    if (normalizedExpr) {
        next.expr = normalizedExpr;
    }
    else if ("expr" in next) {
        delete next.expr;
    }
    if ("cron" in next) {
        delete next.cron;
    }
    const staggerMs = (0, stagger_js_1.normalizeCronStaggerMs)(schedule.staggerMs);
    if (staggerMs !== undefined) {
        next.staggerMs = staggerMs;
    }
    else if ("staggerMs" in next) {
        delete next.staggerMs;
    }
    if (next.kind === "at") {
        delete next.everyMs;
        delete next.anchorMs;
        delete next.expr;
        delete next.tz;
        delete next.staggerMs;
    }
    else if (next.kind === "every") {
        delete next.at;
        delete next.expr;
        delete next.tz;
        delete next.staggerMs;
    }
    else if (next.kind === "cron") {
        delete next.at;
        delete next.everyMs;
        delete next.anchorMs;
    }
    return next;
}
function coercePayload(payload) {
    const next = { ...payload };
    const kindRaw = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(next.kind);
    if (kindRaw === "agentturn") {
        next.kind = "agentTurn";
    }
    else if (kindRaw === "systemevent") {
        next.kind = "systemEvent";
    }
    else if (kindRaw) {
        next.kind = kindRaw;
    }
    if (!next.kind) {
        const hasMessage = Boolean((0, string_coerce_js_1.normalizeOptionalString)(next.message));
        const hasText = Boolean((0, string_coerce_js_1.normalizeOptionalString)(next.text));
        if (hasMessage) {
            next.kind = "agentTurn";
        }
        else if (hasText) {
            next.kind = "systemEvent";
        }
        else if (hasAgentTurnPayloadHint(next)) {
            // Accept partial agentTurn payload patches that only tweak agent-turn-only fields.
            next.kind = "agentTurn";
        }
    }
    if (typeof next.message === "string") {
        const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(next.message) ?? "";
        if (trimmed) {
            next.message = trimmed;
        }
    }
    if (typeof next.text === "string") {
        const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(next.text) ?? "";
        if (trimmed) {
            next.text = trimmed;
        }
    }
    if ("model" in next) {
        const model = (0, delivery_field_schemas_js_1.parseOptionalField)(delivery_field_schemas_js_1.TrimmedNonEmptyStringFieldSchema, next.model);
        if (model !== undefined) {
            next.model = model;
        }
        else {
            delete next.model;
        }
    }
    if ("thinking" in next) {
        const thinking = (0, delivery_field_schemas_js_1.parseOptionalField)(delivery_field_schemas_js_1.TrimmedNonEmptyStringFieldSchema, next.thinking);
        if (thinking !== undefined) {
            next.thinking = thinking;
        }
        else {
            delete next.thinking;
        }
    }
    if ("timeoutSeconds" in next) {
        const timeoutSeconds = (0, delivery_field_schemas_js_1.parseOptionalField)(delivery_field_schemas_js_1.TimeoutSecondsFieldSchema, next.timeoutSeconds);
        if (timeoutSeconds !== undefined) {
            next.timeoutSeconds = timeoutSeconds;
        }
        else {
            delete next.timeoutSeconds;
        }
    }
    if ("fallbacks" in next) {
        const fallbacks = normalizeTrimmedStringArray(next.fallbacks);
        if (fallbacks !== undefined) {
            next.fallbacks = fallbacks;
        }
        else {
            delete next.fallbacks;
        }
    }
    if ("toolsAllow" in next) {
        const toolsAllow = normalizeTrimmedStringArray(next.toolsAllow, { allowNull: true });
        if (toolsAllow !== undefined) {
            next.toolsAllow = toolsAllow;
        }
        else {
            delete next.toolsAllow;
        }
    }
    if ("allowUnsafeExternalContent" in next &&
        typeof next.allowUnsafeExternalContent !== "boolean") {
        delete next.allowUnsafeExternalContent;
    }
    if (next.kind === "systemEvent") {
        delete next.message;
        delete next.model;
        delete next.fallbacks;
        delete next.thinking;
        delete next.timeoutSeconds;
        delete next.lightContext;
        delete next.allowUnsafeExternalContent;
        delete next.toolsAllow;
    }
    else if (next.kind === "agentTurn") {
        delete next.text;
    }
    if ("deliver" in next) {
        delete next.deliver;
    }
    if ("channel" in next) {
        delete next.channel;
    }
    if ("to" in next) {
        delete next.to;
    }
    if ("threadId" in next) {
        delete next.threadId;
    }
    if ("bestEffortDeliver" in next) {
        delete next.bestEffortDeliver;
    }
    if ("provider" in next) {
        delete next.provider;
    }
    return next;
}
function coerceDelivery(delivery) {
    const next = { ...delivery };
    const parsed = (0, delivery_field_schemas_js_1.parseDeliveryInput)(delivery);
    if (parsed.mode !== undefined) {
        next.mode = parsed.mode;
    }
    else if ("mode" in next) {
        delete next.mode;
    }
    if (parsed.channel !== undefined) {
        next.channel = parsed.channel;
    }
    else if ("channel" in next) {
        delete next.channel;
    }
    if (parsed.to !== undefined) {
        next.to = parsed.to;
    }
    else if ("to" in next) {
        delete next.to;
    }
    if (parsed.threadId !== undefined) {
        next.threadId = parsed.threadId;
    }
    else if ("threadId" in next) {
        delete next.threadId;
    }
    if (parsed.accountId !== undefined) {
        next.accountId = parsed.accountId;
    }
    else if ("accountId" in next) {
        delete next.accountId;
    }
    return next;
}
function inferTopLevelPayload(next) {
    const message = (0, string_coerce_js_1.normalizeOptionalString)(next.message) ?? "";
    if (message) {
        return { kind: "agentTurn", message };
    }
    const text = (0, string_coerce_js_1.normalizeOptionalString)(next.text) ?? "";
    if (text) {
        return { kind: "systemEvent", text };
    }
    if (hasAgentTurnPayloadHint(next)) {
        return { kind: "agentTurn" };
    }
    return null;
}
function unwrapJob(raw) {
    if ((0, utils_js_1.isRecord)(raw.data)) {
        return raw.data;
    }
    if ((0, utils_js_1.isRecord)(raw.job)) {
        return raw.job;
    }
    return raw;
}
function normalizeSessionTarget(raw) {
    if (typeof raw !== "string") {
        return undefined;
    }
    const trimmed = raw.trim();
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
    if (lower === "main" || lower === "isolated" || lower === "current") {
        return lower;
    }
    // Support custom session IDs with "session:" prefix
    if (lower.startsWith("session:")) {
        return `session:${(0, session_target_js_1.assertSafeCronSessionTargetId)(trimmed.slice(8))}`;
    }
    return undefined;
}
function normalizeWakeMode(raw) {
    if (typeof raw !== "string") {
        return undefined;
    }
    const trimmed = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (trimmed === "now" || trimmed === "next-heartbeat") {
        return trimmed;
    }
    return undefined;
}
function copyTopLevelAgentTurnFields(next, payload) {
    const copyString = (field) => {
        if ((0, string_coerce_js_1.normalizeOptionalString)(payload[field])) {
            return;
        }
        const value = next[field];
        const normalized = (0, string_coerce_js_1.normalizeOptionalString)(value);
        if (normalized) {
            payload[field] = normalized;
        }
    };
    copyString("model");
    copyString("thinking");
    if (typeof payload.timeoutSeconds !== "number" && typeof next.timeoutSeconds === "number") {
        payload.timeoutSeconds = next.timeoutSeconds;
    }
    if (!Array.isArray(payload.fallbacks) && Array.isArray(next.fallbacks)) {
        const fallbacks = normalizeTrimmedStringArray(next.fallbacks);
        if (fallbacks !== undefined) {
            payload.fallbacks = fallbacks;
        }
    }
    if (!("toolsAllow" in payload) || payload.toolsAllow === undefined) {
        const toolsAllow = normalizeTrimmedStringArray(next.toolsAllow, { allowNull: true });
        if (toolsAllow !== undefined) {
            payload.toolsAllow = toolsAllow;
        }
    }
    if (typeof payload.lightContext !== "boolean" && typeof next.lightContext === "boolean") {
        payload.lightContext = next.lightContext;
    }
    if (typeof payload.allowUnsafeExternalContent !== "boolean" &&
        typeof next.allowUnsafeExternalContent === "boolean") {
        payload.allowUnsafeExternalContent = next.allowUnsafeExternalContent;
    }
}
function stripLegacyTopLevelFields(next) {
    delete next.model;
    delete next.thinking;
    delete next.timeoutSeconds;
    delete next.fallbacks;
    delete next.lightContext;
    delete next.toolsAllow;
    delete next.allowUnsafeExternalContent;
    delete next.message;
    delete next.text;
    delete next.deliver;
    delete next.channel;
    delete next.to;
    delete next.toolsAllow;
    delete next.threadId;
    delete next.bestEffortDeliver;
    delete next.provider;
}
function normalizeCronJobInput(raw, options = DEFAULT_OPTIONS) {
    if (!(0, utils_js_1.isRecord)(raw)) {
        return null;
    }
    const base = unwrapJob(raw);
    const next = { ...base };
    if ("agentId" in base) {
        const agentId = base.agentId;
        if (agentId === null) {
            next.agentId = null;
        }
        else if (typeof agentId === "string") {
            const trimmed = agentId.trim();
            if (trimmed) {
                next.agentId = (0, session_key_js_1.sanitizeAgentId)(trimmed);
            }
            else {
                delete next.agentId;
            }
        }
    }
    if ("sessionKey" in base) {
        const sessionKey = base.sessionKey;
        if (sessionKey === null) {
            next.sessionKey = null;
        }
        else if (typeof sessionKey === "string") {
            const trimmed = sessionKey.trim();
            if (trimmed) {
                next.sessionKey = trimmed;
            }
            else {
                delete next.sessionKey;
            }
        }
    }
    if ("enabled" in base) {
        const enabled = base.enabled;
        if (typeof enabled === "boolean") {
            next.enabled = enabled;
        }
        else if (typeof enabled === "string") {
            const trimmed = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(enabled);
            if (trimmed === "true") {
                next.enabled = true;
            }
            if (trimmed === "false") {
                next.enabled = false;
            }
        }
    }
    if ("sessionTarget" in base) {
        const normalized = normalizeSessionTarget(base.sessionTarget);
        if (normalized) {
            next.sessionTarget = normalized;
        }
        else {
            delete next.sessionTarget;
        }
    }
    if ("wakeMode" in base) {
        const normalized = normalizeWakeMode(base.wakeMode);
        if (normalized) {
            next.wakeMode = normalized;
        }
        else {
            delete next.wakeMode;
        }
    }
    if ((0, utils_js_1.isRecord)(base.schedule)) {
        next.schedule = coerceSchedule(base.schedule);
    }
    if (!("payload" in next) || !(0, utils_js_1.isRecord)(next.payload)) {
        const inferredPayload = inferTopLevelPayload(next);
        if (inferredPayload) {
            next.payload = inferredPayload;
        }
    }
    if ((0, utils_js_1.isRecord)(base.payload)) {
        next.payload = coercePayload(base.payload);
    }
    if ((0, utils_js_1.isRecord)(base.delivery)) {
        next.delivery = coerceDelivery(base.delivery);
    }
    if ("isolation" in next) {
        delete next.isolation;
    }
    const payload = (0, utils_js_1.isRecord)(next.payload) ? next.payload : null;
    if (payload && payload.kind === "agentTurn") {
        copyTopLevelAgentTurnFields(next, payload);
    }
    stripLegacyTopLevelFields(next);
    if (options.applyDefaults) {
        if (!next.wakeMode) {
            next.wakeMode = "now";
        }
        if (typeof next.enabled !== "boolean") {
            next.enabled = true;
        }
        if ((typeof next.name !== "string" || !next.name.trim()) &&
            (0, utils_js_1.isRecord)(next.schedule) &&
            (0, utils_js_1.isRecord)(next.payload)) {
            next.name = (0, normalize_js_1.inferLegacyName)({
                schedule: next.schedule,
                payload: next.payload,
            });
        }
        else if (typeof next.name === "string") {
            const trimmed = next.name.trim();
            if (trimmed) {
                next.name = trimmed;
            }
        }
        if (!next.sessionTarget && (0, utils_js_1.isRecord)(next.payload)) {
            const kind = typeof next.payload.kind === "string" ? next.payload.kind : "";
            // Keep default behavior unchanged for backward compatibility:
            // - systemEvent defaults to "main"
            // - agentTurn defaults to "isolated" (NOT "current", to avoid token accumulation)
            // Users must explicitly specify "current" or "session:xxx" for custom session binding
            if (kind === "systemEvent") {
                next.sessionTarget = "main";
            }
            else if (kind === "agentTurn") {
                next.sessionTarget = "isolated";
            }
        }
        // Resolve "current" sessionTarget to the actual sessionKey from context
        if (next.sessionTarget === "current") {
            if (options.sessionContext?.sessionKey) {
                const sessionKey = options.sessionContext.sessionKey.trim();
                if (sessionKey) {
                    // Store as session:customId format for persistence
                    next.sessionTarget = `session:${(0, session_target_js_1.assertSafeCronSessionTargetId)(sessionKey)}`;
                }
            }
            // If "current" wasn't resolved, fall back to "isolated" behavior
            // This handles CLI/headless usage where no session context exists
            if (next.sessionTarget === "current") {
                next.sessionTarget = "isolated";
            }
        }
        if (next.sessionTarget === "current") {
            const sessionKey = options.sessionContext?.sessionKey?.trim();
            if (sessionKey) {
                next.sessionTarget = `session:${(0, session_target_js_1.assertSafeCronSessionTargetId)(sessionKey)}`;
            }
            else {
                next.sessionTarget = "isolated";
            }
        }
        if ("schedule" in next &&
            (0, utils_js_1.isRecord)(next.schedule) &&
            next.schedule.kind === "at" &&
            !("deleteAfterRun" in next)) {
            next.deleteAfterRun = true;
        }
        if ("schedule" in next && (0, utils_js_1.isRecord)(next.schedule) && next.schedule.kind === "cron") {
            const schedule = next.schedule;
            const explicit = (0, stagger_js_1.normalizeCronStaggerMs)(schedule.staggerMs);
            if (explicit !== undefined) {
                schedule.staggerMs = explicit;
            }
            else {
                const expr = typeof schedule.expr === "string" ? schedule.expr : "";
                const defaultStaggerMs = (0, stagger_js_1.resolveDefaultCronStaggerMs)(expr);
                if (defaultStaggerMs !== undefined) {
                    schedule.staggerMs = defaultStaggerMs;
                }
            }
        }
        const payload = (0, utils_js_1.isRecord)(next.payload) ? next.payload : null;
        const payloadKind = payload && typeof payload.kind === "string" ? payload.kind : "";
        const sessionTarget = typeof next.sessionTarget === "string" ? next.sessionTarget : "";
        // Support "isolated", custom session IDs (session:xxx), and resolved "current" as isolated-like targets
        const isIsolatedAgentTurn = sessionTarget === "isolated" ||
            sessionTarget === "current" ||
            sessionTarget.startsWith("session:") ||
            (sessionTarget === "" && payloadKind === "agentTurn");
        const hasDelivery = "delivery" in next && next.delivery !== undefined;
        if (!hasDelivery && isIsolatedAgentTurn && payloadKind === "agentTurn") {
            next.delivery = { mode: "announce" };
        }
    }
    return next;
}
function normalizeCronJobCreate(raw, options) {
    return normalizeCronJobInput(raw, {
        applyDefaults: true,
        ...options,
    });
}
function normalizeCronJobPatch(raw, options) {
    return normalizeCronJobInput(raw, {
        applyDefaults: false,
        ...options,
    });
}
