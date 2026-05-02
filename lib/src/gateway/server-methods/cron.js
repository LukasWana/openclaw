"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cronHandlers = void 0;
const normalize_js_1 = require("../../cron/normalize.js");
const run_log_js_1 = require("../../cron/run-log.js");
const session_target_js_1 = require("../../cron/session-target.js");
const validate_timestamp_js_1 = require("../../cron/validate-timestamp.js");
const errors_js_1 = require("../../infra/errors.js");
const index_js_1 = require("../protocol/index.js");
exports.cronHandlers = {
    wake: ({ params, respond, context }) => {
        if (!(0, index_js_1.validateWakeParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid wake params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateWakeParams.errors)}`));
            return;
        }
        const p = params;
        const result = context.cron.wake({ mode: p.mode, text: p.text });
        respond(true, result, undefined);
    },
    "cron.list": async ({ params, respond, context }) => {
        if (!(0, index_js_1.validateCronListParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid cron.list params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateCronListParams.errors)}`));
            return;
        }
        const p = params;
        const page = await context.cron.listPage({
            includeDisabled: p.includeDisabled,
            limit: p.limit,
            offset: p.offset,
            query: p.query,
            enabled: p.enabled,
            sortBy: p.sortBy,
            sortDir: p.sortDir,
        });
        respond(true, page, undefined);
    },
    "cron.status": async ({ params, respond, context }) => {
        if (!(0, index_js_1.validateCronStatusParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid cron.status params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateCronStatusParams.errors)}`));
            return;
        }
        const status = await context.cron.status();
        respond(true, status, undefined);
    },
    "cron.add": async ({ params, respond, context }) => {
        const sessionKey = typeof params?.sessionKey === "string"
            ? params.sessionKey
            : undefined;
        let normalized;
        try {
            normalized =
                (0, normalize_js_1.normalizeCronJobCreate)(params, {
                    sessionContext: { sessionKey },
                }) ?? params;
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid cron.add params: ${(0, errors_js_1.formatErrorMessage)(err)}`));
            return;
        }
        if (!(0, index_js_1.validateCronAddParams)(normalized)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid cron.add params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateCronAddParams.errors)}`));
            return;
        }
        const jobCreate = normalized;
        const timestampValidation = (0, validate_timestamp_js_1.validateScheduleTimestamp)(jobCreate.schedule);
        if (!timestampValidation.ok) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, timestampValidation.message));
            return;
        }
        const job = await context.cron.add(jobCreate);
        context.logGateway.info("cron: job created", { jobId: job.id, schedule: jobCreate.schedule });
        respond(true, job, undefined);
    },
    "cron.update": async ({ params, respond, context }) => {
        let normalizedPatch;
        try {
            normalizedPatch = (0, normalize_js_1.normalizeCronJobPatch)(params?.patch);
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid cron.update params: ${(0, errors_js_1.formatErrorMessage)(err)}`));
            return;
        }
        const candidate = normalizedPatch && typeof params === "object" && params !== null
            ? { ...params, patch: normalizedPatch }
            : params;
        if (!(0, index_js_1.validateCronUpdateParams)(candidate)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid cron.update params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateCronUpdateParams.errors)}`));
            return;
        }
        const p = candidate;
        const jobId = p.id ?? p.jobId;
        if (!jobId) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "invalid cron.update params: missing id"));
            return;
        }
        const patch = p.patch;
        if (patch.schedule) {
            const timestampValidation = (0, validate_timestamp_js_1.validateScheduleTimestamp)(patch.schedule);
            if (!timestampValidation.ok) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, timestampValidation.message));
                return;
            }
        }
        const job = await context.cron.update(jobId, patch);
        context.logGateway.info("cron: job updated", { jobId });
        respond(true, job, undefined);
    },
    "cron.remove": async ({ params, respond, context }) => {
        if (!(0, index_js_1.validateCronRemoveParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid cron.remove params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateCronRemoveParams.errors)}`));
            return;
        }
        const p = params;
        const jobId = p.id ?? p.jobId;
        if (!jobId) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "invalid cron.remove params: missing id"));
            return;
        }
        const result = await context.cron.remove(jobId);
        if (result.removed) {
            context.logGateway.info("cron: job removed", { jobId });
        }
        respond(true, result, undefined);
    },
    "cron.run": async ({ params, respond, context }) => {
        if (!(0, index_js_1.validateCronRunParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid cron.run params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateCronRunParams.errors)}`));
            return;
        }
        const p = params;
        const jobId = p.id ?? p.jobId;
        if (!jobId) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "invalid cron.run params: missing id"));
            return;
        }
        let result;
        try {
            result = await context.cron.enqueueRun(jobId, p.mode ?? "force");
        }
        catch (error) {
            if ((0, session_target_js_1.isInvalidCronSessionTargetIdError)(error)) {
                respond(true, { ok: true, ran: false, reason: "invalid-spec" }, undefined);
                return;
            }
            throw error;
        }
        respond(true, result, undefined);
    },
    "cron.runs": async ({ params, respond, context }) => {
        if (!(0, index_js_1.validateCronRunsParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid cron.runs params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateCronRunsParams.errors)}`));
            return;
        }
        const p = params;
        const explicitScope = p.scope;
        const jobId = p.id ?? p.jobId;
        const scope = explicitScope ?? (jobId ? "job" : "all");
        if (scope === "job" && !jobId) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "invalid cron.runs params: missing id"));
            return;
        }
        if (scope === "all") {
            const jobs = await context.cron.list({ includeDisabled: true });
            const jobNameById = Object.fromEntries(jobs
                .filter((job) => typeof job.id === "string" && typeof job.name === "string")
                .map((job) => [job.id, job.name]));
            const page = await (0, run_log_js_1.readCronRunLogEntriesPageAll)({
                storePath: context.cronStorePath,
                limit: p.limit,
                offset: p.offset,
                statuses: p.statuses,
                status: p.status,
                deliveryStatuses: p.deliveryStatuses,
                deliveryStatus: p.deliveryStatus,
                query: p.query,
                sortDir: p.sortDir,
                jobNameById,
            });
            respond(true, page, undefined);
            return;
        }
        let logPath;
        try {
            logPath = (0, run_log_js_1.resolveCronRunLogPath)({
                storePath: context.cronStorePath,
                jobId: jobId,
            });
        }
        catch {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "invalid cron.runs params: invalid id"));
            return;
        }
        const page = await (0, run_log_js_1.readCronRunLogEntriesPage)(logPath, {
            limit: p.limit,
            offset: p.offset,
            jobId: jobId,
            statuses: p.statuses,
            status: p.status,
            deliveryStatuses: p.deliveryStatuses,
            deliveryStatus: p.deliveryStatus,
            query: p.query,
            sortDir: p.sortDir,
        });
        respond(true, page, undefined);
    },
};
