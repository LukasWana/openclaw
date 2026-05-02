"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.maybeRepairLegacyCronStore = maybeRepairLegacyCronStore;
const command_format_js_1 = require("../cli/command-format.js");
const store_js_1 = require("../cron/store.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const note_js_1 = require("../terminal/note.js");
const utils_js_1 = require("../utils.js");
const doctor_cron_store_migration_js_1 = require("./doctor-cron-store-migration.js");
function pluralize(count, noun) {
    return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
function formatLegacyIssuePreview(issues) {
    const lines = [];
    if (issues.jobId) {
        lines.push(`- ${pluralize(issues.jobId, "job")} still uses legacy \`jobId\``);
    }
    if (issues.legacyScheduleString) {
        lines.push(`- ${pluralize(issues.legacyScheduleString, "job")} stores schedule as a bare string`);
    }
    if (issues.legacyScheduleCron) {
        lines.push(`- ${pluralize(issues.legacyScheduleCron, "job")} still uses \`schedule.cron\``);
    }
    if (issues.legacyPayloadKind) {
        lines.push(`- ${pluralize(issues.legacyPayloadKind, "job")} needs payload kind normalization`);
    }
    if (issues.legacyPayloadProvider) {
        lines.push(`- ${pluralize(issues.legacyPayloadProvider, "job")} still uses payload \`provider\` as a delivery alias`);
    }
    if (issues.legacyTopLevelPayloadFields) {
        lines.push(`- ${pluralize(issues.legacyTopLevelPayloadFields, "job")} still uses top-level payload fields`);
    }
    if (issues.legacyTopLevelDeliveryFields) {
        lines.push(`- ${pluralize(issues.legacyTopLevelDeliveryFields, "job")} still uses top-level delivery fields`);
    }
    if (issues.legacyDeliveryMode) {
        lines.push(`- ${pluralize(issues.legacyDeliveryMode, "job")} still uses delivery mode \`deliver\``);
    }
    return lines;
}
function migrateLegacyNotifyFallback(params) {
    let changed = false;
    const warnings = [];
    for (const raw of params.jobs) {
        if (!("notify" in raw)) {
            continue;
        }
        const jobName = (0, string_coerce_js_1.normalizeOptionalString)(raw.name) ?? (0, string_coerce_js_1.normalizeOptionalString)(raw.id) ?? "<unnamed>";
        const notify = raw.notify === true;
        if (!notify) {
            delete raw.notify;
            changed = true;
            continue;
        }
        const delivery = raw.delivery && typeof raw.delivery === "object" && !Array.isArray(raw.delivery)
            ? raw.delivery
            : null;
        const mode = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(delivery?.mode);
        const to = (0, string_coerce_js_1.normalizeOptionalString)(delivery?.to);
        if (mode === "webhook" && to) {
            delete raw.notify;
            changed = true;
            continue;
        }
        if ((mode === undefined || mode === "none" || mode === "webhook") && params.legacyWebhook) {
            raw.delivery = {
                ...delivery,
                mode: "webhook",
                to: mode === "none" ? params.legacyWebhook : (to ?? params.legacyWebhook),
            };
            delete raw.notify;
            changed = true;
            continue;
        }
        if (!params.legacyWebhook) {
            warnings.push(`Cron job "${jobName}" still uses legacy notify fallback, but cron.webhook is unset so doctor cannot migrate it automatically.`);
            continue;
        }
        warnings.push(`Cron job "${jobName}" uses legacy notify fallback alongside delivery mode "${mode}". Migrate it manually so webhook delivery does not replace existing announce behavior.`);
    }
    return { changed, warnings };
}
async function maybeRepairLegacyCronStore(params) {
    const storePath = (0, store_js_1.resolveCronStorePath)(params.cfg.cron?.store);
    const store = await (0, store_js_1.loadCronStore)(storePath);
    const rawJobs = (store.jobs ?? []);
    if (rawJobs.length === 0) {
        return;
    }
    const normalized = (0, doctor_cron_store_migration_js_1.normalizeStoredCronJobs)(rawJobs);
    const legacyWebhook = (0, string_coerce_js_1.normalizeOptionalString)(params.cfg.cron?.webhook);
    const notifyCount = rawJobs.filter((job) => job.notify === true).length;
    const previewLines = formatLegacyIssuePreview(normalized.issues);
    if (notifyCount > 0) {
        previewLines.push(`- ${pluralize(notifyCount, "job")} still uses legacy \`notify: true\` webhook fallback`);
    }
    if (previewLines.length === 0) {
        return;
    }
    (0, note_js_1.note)([
        `Legacy cron job storage detected at ${(0, utils_js_1.shortenHomePath)(storePath)}.`,
        ...previewLines,
        `Repair with ${(0, command_format_js_1.formatCliCommand)("openclaw doctor --fix")} to normalize the store before the next scheduler run.`,
    ].join("\n"), "Cron");
    const shouldRepair = await params.prompter.confirm({
        message: "Repair legacy cron jobs now?",
        initialValue: true,
    });
    if (!shouldRepair) {
        return;
    }
    const notifyMigration = migrateLegacyNotifyFallback({
        jobs: rawJobs,
        legacyWebhook,
    });
    const changed = normalized.mutated || notifyMigration.changed;
    if (!changed && notifyMigration.warnings.length === 0) {
        return;
    }
    if (changed) {
        await (0, store_js_1.saveCronStore)(storePath, {
            version: 1,
            jobs: rawJobs,
        });
        (0, note_js_1.note)(`Cron store normalized at ${(0, utils_js_1.shortenHomePath)(storePath)}.`, "Doctor changes");
    }
    if (notifyMigration.warnings.length > 0) {
        (0, note_js_1.note)(notifyMigration.warnings.join("\n"), "Doctor warnings");
    }
}
