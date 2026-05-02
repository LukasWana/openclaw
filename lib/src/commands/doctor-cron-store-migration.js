"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeStoredCronJobs = normalizeStoredCronJobs;
const normalize_job_identity_js_1 = require("../cron/normalize-job-identity.js");
const parse_js_1 = require("../cron/parse.js");
const schedule_js_1 = require("../cron/schedule.js");
const normalize_js_1 = require("../cron/service/normalize.js");
const stagger_js_1 = require("../cron/stagger.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const doctor_cron_legacy_delivery_js_1 = require("./doctor-cron-legacy-delivery.js");
const doctor_cron_payload_migration_js_1 = require("./doctor-cron-payload-migration.js");
function incrementIssue(issues, key) {
    issues[key] = (issues[key] ?? 0) + 1;
}
function normalizePayloadKind(payload) {
    const raw = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(payload.kind) ?? "";
    if (raw === "agentturn") {
        if (payload.kind !== "agentTurn") {
            payload.kind = "agentTurn";
            return true;
        }
        return false;
    }
    if (raw === "systemevent") {
        if (payload.kind !== "systemEvent") {
            payload.kind = "systemEvent";
            return true;
        }
        return false;
    }
    return false;
}
function inferPayloadIfMissing(raw) {
    const message = (0, string_coerce_js_1.normalizeOptionalString)(raw.message) ?? "";
    const text = (0, string_coerce_js_1.normalizeOptionalString)(raw.text) ?? "";
    const command = (0, string_coerce_js_1.normalizeOptionalString)(raw.command) ?? "";
    if (message) {
        raw.payload = { kind: "agentTurn", message };
        return true;
    }
    if (text) {
        raw.payload = { kind: "systemEvent", text };
        return true;
    }
    if (command) {
        raw.payload = { kind: "systemEvent", text: command };
        return true;
    }
    return false;
}
function copyTopLevelAgentTurnFields(raw, payload) {
    let mutated = false;
    const copyTrimmedString = (field) => {
        const existing = (0, string_coerce_js_1.normalizeOptionalString)(payload[field]);
        if (existing) {
            return;
        }
        const value = (0, string_coerce_js_1.normalizeOptionalString)(raw[field]);
        if (value) {
            payload[field] = value;
            mutated = true;
        }
    };
    copyTrimmedString("model");
    copyTrimmedString("thinking");
    if (typeof payload.timeoutSeconds !== "number" &&
        typeof raw.timeoutSeconds === "number" &&
        Number.isFinite(raw.timeoutSeconds)) {
        payload.timeoutSeconds = Math.max(0, Math.floor(raw.timeoutSeconds));
        mutated = true;
    }
    if (typeof payload.allowUnsafeExternalContent !== "boolean" &&
        typeof raw.allowUnsafeExternalContent === "boolean") {
        payload.allowUnsafeExternalContent = raw.allowUnsafeExternalContent;
        mutated = true;
    }
    if (typeof payload.deliver !== "boolean" && typeof raw.deliver === "boolean") {
        payload.deliver = raw.deliver;
        mutated = true;
    }
    const channel = (0, string_coerce_js_1.normalizeOptionalString)(raw.channel);
    if (typeof payload.channel !== "string" && channel) {
        payload.channel = channel;
        mutated = true;
    }
    const to = (0, string_coerce_js_1.normalizeOptionalString)(raw.to);
    if (typeof payload.to !== "string" && to) {
        payload.to = to;
        mutated = true;
    }
    const rawThreadId = (0, string_coerce_js_1.normalizeOptionalString)(raw.threadId);
    if (!("threadId" in payload) &&
        ((typeof raw.threadId === "number" && Number.isFinite(raw.threadId)) || Boolean(rawThreadId))) {
        payload.threadId = rawThreadId ?? raw.threadId;
        mutated = true;
    }
    if (typeof payload.bestEffortDeliver !== "boolean" &&
        typeof raw.bestEffortDeliver === "boolean") {
        payload.bestEffortDeliver = raw.bestEffortDeliver;
        mutated = true;
    }
    const provider = (0, string_coerce_js_1.normalizeOptionalString)(raw.provider);
    if (typeof payload.provider !== "string" && provider) {
        payload.provider = provider;
        mutated = true;
    }
    return mutated;
}
function stripLegacyTopLevelFields(raw) {
    if ("model" in raw) {
        delete raw.model;
    }
    if ("thinking" in raw) {
        delete raw.thinking;
    }
    if ("timeoutSeconds" in raw) {
        delete raw.timeoutSeconds;
    }
    if ("allowUnsafeExternalContent" in raw) {
        delete raw.allowUnsafeExternalContent;
    }
    if ("message" in raw) {
        delete raw.message;
    }
    if ("text" in raw) {
        delete raw.text;
    }
    if ("deliver" in raw) {
        delete raw.deliver;
    }
    if ("channel" in raw) {
        delete raw.channel;
    }
    if ("to" in raw) {
        delete raw.to;
    }
    if ("threadId" in raw) {
        delete raw.threadId;
    }
    if ("bestEffortDeliver" in raw) {
        delete raw.bestEffortDeliver;
    }
    if ("provider" in raw) {
        delete raw.provider;
    }
    if ("command" in raw) {
        delete raw.command;
    }
    if ("timeout" in raw) {
        delete raw.timeout;
    }
}
function normalizeStoredCronJobs(jobs) {
    const issues = {};
    let mutated = false;
    for (const raw of jobs) {
        const jobIssues = new Set();
        const trackIssue = (key) => {
            if (jobIssues.has(key)) {
                return;
            }
            jobIssues.add(key);
            incrementIssue(issues, key);
        };
        const state = raw.state;
        if (!state || typeof state !== "object" || Array.isArray(state)) {
            raw.state = {};
            mutated = true;
        }
        const idNorm = (0, normalize_job_identity_js_1.normalizeCronJobIdentityFields)(raw);
        if (idNorm.mutated) {
            mutated = true;
        }
        if (idNorm.legacyJobIdIssue) {
            trackIssue("jobId");
        }
        if (typeof raw.schedule === "string") {
            const expr = raw.schedule.trim();
            raw.schedule = { kind: "cron", expr };
            mutated = true;
            trackIssue("legacyScheduleString");
        }
        const nameRaw = raw.name;
        if (typeof nameRaw !== "string" || nameRaw.trim().length === 0) {
            raw.name = (0, normalize_js_1.inferLegacyName)({
                schedule: raw.schedule,
                payload: raw.payload,
            });
            mutated = true;
        }
        else {
            raw.name = nameRaw.trim();
        }
        const desc = (0, string_coerce_js_1.normalizeOptionalString)(raw.description);
        if (raw.description !== desc) {
            raw.description = desc;
            mutated = true;
        }
        if ("sessionKey" in raw) {
            const sessionKey = typeof raw.sessionKey === "string" ? (0, string_coerce_js_1.normalizeOptionalString)(raw.sessionKey) : undefined;
            if (raw.sessionKey !== sessionKey) {
                raw.sessionKey = sessionKey;
                mutated = true;
            }
        }
        if (typeof raw.enabled !== "boolean") {
            raw.enabled = true;
            mutated = true;
        }
        const wakeModeRaw = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw.wakeMode) ?? "";
        if (wakeModeRaw === "next-heartbeat") {
            if (raw.wakeMode !== "next-heartbeat") {
                raw.wakeMode = "next-heartbeat";
                mutated = true;
            }
        }
        else if (wakeModeRaw === "now") {
            if (raw.wakeMode !== "now") {
                raw.wakeMode = "now";
                mutated = true;
            }
        }
        else {
            raw.wakeMode = "now";
            mutated = true;
        }
        const payload = raw.payload;
        if ((!payload || typeof payload !== "object" || Array.isArray(payload)) &&
            inferPayloadIfMissing(raw)) {
            mutated = true;
            trackIssue("legacyTopLevelPayloadFields");
        }
        const payloadRecord = raw.payload && typeof raw.payload === "object" && !Array.isArray(raw.payload)
            ? raw.payload
            : null;
        if (payloadRecord) {
            if (normalizePayloadKind(payloadRecord)) {
                mutated = true;
                trackIssue("legacyPayloadKind");
            }
            if (!payloadRecord.kind) {
                if ((0, string_coerce_js_1.normalizeOptionalString)(payloadRecord.message)) {
                    payloadRecord.kind = "agentTurn";
                    mutated = true;
                    trackIssue("legacyPayloadKind");
                }
                else if ((0, string_coerce_js_1.normalizeOptionalString)(payloadRecord.text)) {
                    payloadRecord.kind = "systemEvent";
                    mutated = true;
                    trackIssue("legacyPayloadKind");
                }
            }
            if (payloadRecord.kind === "agentTurn" && copyTopLevelAgentTurnFields(raw, payloadRecord)) {
                mutated = true;
            }
        }
        const hadLegacyTopLevelPayloadFields = "model" in raw ||
            "thinking" in raw ||
            "timeoutSeconds" in raw ||
            "allowUnsafeExternalContent" in raw ||
            "message" in raw ||
            "text" in raw ||
            "command" in raw ||
            "timeout" in raw;
        const hadLegacyTopLevelDeliveryFields = "deliver" in raw ||
            "channel" in raw ||
            "to" in raw ||
            "threadId" in raw ||
            "bestEffortDeliver" in raw ||
            "provider" in raw;
        if (hadLegacyTopLevelPayloadFields || hadLegacyTopLevelDeliveryFields) {
            stripLegacyTopLevelFields(raw);
            mutated = true;
            if (hadLegacyTopLevelPayloadFields) {
                trackIssue("legacyTopLevelPayloadFields");
            }
            if (hadLegacyTopLevelDeliveryFields) {
                trackIssue("legacyTopLevelDeliveryFields");
            }
        }
        if (payloadRecord) {
            const hadLegacyPayloadProvider = Boolean((0, string_coerce_js_1.normalizeOptionalString)(payloadRecord.provider));
            if ((0, doctor_cron_payload_migration_js_1.migrateLegacyCronPayload)(payloadRecord)) {
                mutated = true;
                if (hadLegacyPayloadProvider) {
                    trackIssue("legacyPayloadProvider");
                }
            }
        }
        const schedule = raw.schedule;
        if (schedule && typeof schedule === "object" && !Array.isArray(schedule)) {
            const sched = schedule;
            const kind = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(sched.kind) ?? "";
            if (!kind && ("at" in sched || "atMs" in sched)) {
                sched.kind = "at";
                mutated = true;
            }
            const atRaw = (0, string_coerce_js_1.normalizeOptionalString)(sched.at) ?? "";
            const atMsRaw = sched.atMs;
            const parsedAtMs = typeof atMsRaw === "number"
                ? atMsRaw
                : typeof atMsRaw === "string"
                    ? (0, parse_js_1.parseAbsoluteTimeMs)(atMsRaw)
                    : atRaw
                        ? (0, parse_js_1.parseAbsoluteTimeMs)(atRaw)
                        : null;
            if (parsedAtMs !== null) {
                sched.at = new Date(parsedAtMs).toISOString();
                if ("atMs" in sched) {
                    delete sched.atMs;
                }
                mutated = true;
            }
            const everyMsRaw = sched.everyMs;
            const everyMsCoerced = (0, schedule_js_1.coerceFiniteScheduleNumber)(everyMsRaw);
            const everyMs = everyMsCoerced !== undefined ? Math.floor(everyMsCoerced) : null;
            if (everyMs !== null && everyMsRaw !== everyMs) {
                sched.everyMs = everyMs;
                mutated = true;
            }
            if ((kind === "every" || sched.kind === "every") && everyMs !== null) {
                const anchorRaw = sched.anchorMs;
                const anchorCoerced = (0, schedule_js_1.coerceFiniteScheduleNumber)(anchorRaw);
                const normalizedAnchor = anchorCoerced !== undefined
                    ? Math.max(0, Math.floor(anchorCoerced))
                    : typeof raw.createdAtMs === "number" && Number.isFinite(raw.createdAtMs)
                        ? Math.max(0, Math.floor(raw.createdAtMs))
                        : typeof raw.updatedAtMs === "number" && Number.isFinite(raw.updatedAtMs)
                            ? Math.max(0, Math.floor(raw.updatedAtMs))
                            : null;
                if (normalizedAnchor !== null && anchorRaw !== normalizedAnchor) {
                    sched.anchorMs = normalizedAnchor;
                    mutated = true;
                }
            }
            const exprRaw = (0, string_coerce_js_1.normalizeOptionalString)(sched.expr) ?? "";
            const legacyCronRaw = (0, string_coerce_js_1.normalizeOptionalString)(sched.cron) ?? "";
            let normalizedExpr = exprRaw;
            if (!normalizedExpr && legacyCronRaw) {
                normalizedExpr = legacyCronRaw;
                sched.expr = normalizedExpr;
                mutated = true;
                trackIssue("legacyScheduleCron");
            }
            if (typeof sched.expr === "string" && sched.expr !== normalizedExpr) {
                sched.expr = normalizedExpr;
                mutated = true;
            }
            if ("cron" in sched) {
                delete sched.cron;
                mutated = true;
                trackIssue("legacyScheduleCron");
            }
            if ((kind === "cron" || sched.kind === "cron") && normalizedExpr) {
                const explicitStaggerMs = (0, stagger_js_1.normalizeCronStaggerMs)(sched.staggerMs);
                const defaultStaggerMs = (0, stagger_js_1.resolveDefaultCronStaggerMs)(normalizedExpr);
                const targetStaggerMs = explicitStaggerMs ?? defaultStaggerMs;
                if (targetStaggerMs === undefined) {
                    if ("staggerMs" in sched) {
                        delete sched.staggerMs;
                        mutated = true;
                    }
                }
                else if (sched.staggerMs !== targetStaggerMs) {
                    sched.staggerMs = targetStaggerMs;
                    mutated = true;
                }
            }
        }
        const delivery = raw.delivery;
        if (delivery && typeof delivery === "object" && !Array.isArray(delivery)) {
            const modeRaw = delivery.mode;
            if (typeof modeRaw === "string") {
                const lowered = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(modeRaw) ?? "";
                if (lowered === "deliver") {
                    delivery.mode = "announce";
                    mutated = true;
                    trackIssue("legacyDeliveryMode");
                }
            }
            else if (modeRaw === undefined || modeRaw === null) {
                delivery.mode = "announce";
                mutated = true;
            }
        }
        const isolation = raw.isolation;
        if (isolation && typeof isolation === "object" && !Array.isArray(isolation)) {
            delete raw.isolation;
            mutated = true;
        }
        const payloadKind = payloadRecord && typeof payloadRecord.kind === "string" ? payloadRecord.kind : "";
        const rawSessionTarget = (0, string_coerce_js_1.normalizeOptionalString)(raw.sessionTarget) ?? "";
        const loweredSessionTarget = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(rawSessionTarget);
        if (loweredSessionTarget === "main" || loweredSessionTarget === "isolated") {
            if (raw.sessionTarget !== loweredSessionTarget) {
                raw.sessionTarget = loweredSessionTarget;
                mutated = true;
            }
        }
        else if (loweredSessionTarget.startsWith("session:")) {
            const customSessionId = rawSessionTarget.slice(8).trim();
            if (customSessionId) {
                const normalizedSessionTarget = `session:${customSessionId}`;
                if (raw.sessionTarget !== normalizedSessionTarget) {
                    raw.sessionTarget = normalizedSessionTarget;
                    mutated = true;
                }
            }
        }
        else if (loweredSessionTarget === "current") {
            if (raw.sessionTarget !== "isolated") {
                raw.sessionTarget = "isolated";
                mutated = true;
            }
        }
        else {
            const inferredSessionTarget = payloadKind === "agentTurn" ? "isolated" : "main";
            if (raw.sessionTarget !== inferredSessionTarget) {
                raw.sessionTarget = inferredSessionTarget;
                mutated = true;
            }
        }
        const sessionTarget = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw.sessionTarget) ?? "";
        const isIsolatedAgentTurn = sessionTarget === "isolated" ||
            sessionTarget === "current" ||
            sessionTarget.startsWith("session:") ||
            (sessionTarget === "" && payloadKind === "agentTurn");
        const hasDelivery = delivery && typeof delivery === "object" && !Array.isArray(delivery);
        const normalizedLegacy = (0, doctor_cron_legacy_delivery_js_1.normalizeLegacyDeliveryInput)({
            delivery: hasDelivery ? delivery : null,
            payload: payloadRecord,
        });
        if (isIsolatedAgentTurn && payloadKind === "agentTurn") {
            if (!hasDelivery && normalizedLegacy.delivery) {
                raw.delivery = normalizedLegacy.delivery;
                mutated = true;
            }
            else if (!hasDelivery) {
                raw.delivery = { mode: "announce" };
                mutated = true;
            }
            else if (normalizedLegacy.mutated && normalizedLegacy.delivery) {
                raw.delivery = normalizedLegacy.delivery;
                mutated = true;
            }
        }
        else if (normalizedLegacy.mutated && normalizedLegacy.delivery) {
            raw.delivery = normalizedLegacy.delivery;
            mutated = true;
        }
    }
    return { issues, jobs, mutated };
}
