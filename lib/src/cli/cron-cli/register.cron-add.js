"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerCronStatusCommand = registerCronStatusCommand;
exports.registerCronListCommand = registerCronListCommand;
exports.registerCronAddCommand = registerCronAddCommand;
const session_key_js_1 = require("../../routing/session-key.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const gateway_rpc_js_1 = require("../gateway-rpc.js");
const helpers_js_1 = require("../program/helpers.js");
const schedule_options_js_1 = require("./schedule-options.js");
const shared_js_1 = require("./shared.js");
function registerCronStatusCommand(cron) {
    (0, gateway_rpc_js_1.addGatewayClientOptions)(cron
        .command("status")
        .description("Show cron scheduler status")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        try {
            const res = await (0, gateway_rpc_js_1.callGatewayFromCli)("cron.status", opts, {});
            (0, shared_js_1.printCronJson)(res);
        }
        catch (err) {
            (0, shared_js_1.handleCronCliError)(err);
        }
    }));
}
function registerCronListCommand(cron) {
    (0, gateway_rpc_js_1.addGatewayClientOptions)(cron
        .command("list")
        .description("List cron jobs")
        .option("--all", "Include disabled jobs", false)
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        try {
            const res = await (0, gateway_rpc_js_1.callGatewayFromCli)("cron.list", opts, {
                includeDisabled: Boolean(opts.all),
            });
            if (opts.json) {
                (0, shared_js_1.printCronJson)(res);
                return;
            }
            const jobs = res?.jobs ?? [];
            (0, shared_js_1.printCronList)(jobs, runtime_js_1.defaultRuntime);
        }
        catch (err) {
            (0, shared_js_1.handleCronCliError)(err);
        }
    }));
}
function registerCronAddCommand(cron) {
    (0, gateway_rpc_js_1.addGatewayClientOptions)(cron
        .command("add")
        .alias("create")
        .description("Add a cron job")
        .requiredOption("--name <name>", "Job name")
        .option("--description <text>", "Optional description")
        .option("--disabled", "Create job disabled", false)
        .option("--delete-after-run", "Delete one-shot job after it succeeds", false)
        .option("--keep-after-run", "Keep one-shot job after it succeeds", false)
        .option("--agent <id>", "Agent id for this job")
        .option("--session <target>", "Session target (main|isolated)")
        .option("--session-key <key>", "Session key for job routing (e.g. agent:my-agent:my-session)")
        .option("--wake <mode>", "Wake mode (now|next-heartbeat)", "now")
        .option("--at <when>", "Run once at time (ISO with offset, or +duration). Use --tz for offset-less datetimes")
        .option("--every <duration>", "Run every duration (e.g. 10m, 1h)")
        .option("--cron <expr>", "Cron expression (5-field or 6-field with seconds)")
        .option("--tz <iana>", "Timezone for cron expressions (IANA)", "")
        .option("--stagger <duration>", "Cron stagger window (e.g. 30s, 5m)")
        .option("--exact", "Disable cron staggering (set stagger to 0)", false)
        .option("--system-event <text>", "System event payload (main session)")
        .option("--message <text>", "Agent message payload")
        .option("--thinking <level>", "Thinking level for agent jobs (off|minimal|low|medium|high|xhigh)")
        .option("--model <model>", "Model override for agent jobs (provider/model or alias)")
        .option("--timeout-seconds <n>", "Timeout seconds for agent jobs")
        .option("--light-context", "Use lightweight bootstrap context for agent jobs", false)
        .option("--tools <csv>", "Comma-separated tool allow-list (e.g. exec,read,write)")
        .option("--announce", "Announce summary to a chat (subagent-style)", false)
        .option("--deliver", "Deprecated (use --announce). Announces a summary to a chat.")
        .option("--no-deliver", "Disable announce delivery and skip main-session summary")
        .option("--channel <channel>", `Delivery channel (${(0, shared_js_1.getCronChannelOptions)()})`, "last")
        .option("--to <dest>", "Delivery destination (E.164, Telegram chatId, or Discord channel/user)")
        .option("--account <id>", "Channel account id for delivery (multi-account setups)")
        .option("--best-effort-deliver", "Do not fail the job if delivery fails", false)
        .option("--json", "Output JSON", false)
        .action(async (opts, cmd) => {
        try {
            const schedule = (0, schedule_options_js_1.resolveCronCreateSchedule)({
                at: opts.at,
                cron: opts.cron,
                every: opts.every,
                exact: opts.exact,
                stagger: opts.stagger,
                tz: opts.tz,
            });
            const wakeMode = (0, string_coerce_js_1.normalizeOptionalString)(opts.wake) ?? "now";
            if (wakeMode !== "now" && wakeMode !== "next-heartbeat") {
                throw new Error("--wake must be now or next-heartbeat");
            }
            const rawAgentId = (0, string_coerce_js_1.normalizeOptionalString)(opts.agent);
            const agentId = rawAgentId ? (0, session_key_js_1.sanitizeAgentId)(rawAgentId) : undefined;
            const hasAnnounce = Boolean(opts.announce) || opts.deliver === true;
            const hasNoDeliver = opts.deliver === false;
            const deliveryFlagCount = [hasAnnounce, hasNoDeliver].filter(Boolean).length;
            if (deliveryFlagCount > 1) {
                throw new Error("Choose at most one of --announce or --no-deliver");
            }
            const payload = (() => {
                const systemEvent = (0, string_coerce_js_1.normalizeOptionalString)(opts.systemEvent) ?? "";
                const message = (0, string_coerce_js_1.normalizeOptionalString)(opts.message) ?? "";
                const chosen = [Boolean(systemEvent), Boolean(message)].filter(Boolean).length;
                if (chosen !== 1) {
                    throw new Error("Choose exactly one payload: --system-event or --message");
                }
                if (systemEvent) {
                    return { kind: "systemEvent", text: systemEvent };
                }
                const timeoutSeconds = (0, helpers_js_1.parsePositiveIntOrUndefined)(opts.timeoutSeconds);
                return {
                    kind: "agentTurn",
                    message,
                    model: (0, string_coerce_js_1.normalizeOptionalString)(opts.model),
                    thinking: (0, string_coerce_js_1.normalizeOptionalString)(opts.thinking),
                    timeoutSeconds: timeoutSeconds && Number.isFinite(timeoutSeconds) ? timeoutSeconds : undefined,
                    lightContext: opts.lightContext === true ? true : undefined,
                    toolsAllow: typeof opts.tools === "string" && opts.tools.trim()
                        ? opts.tools
                            .split(",")
                            .map((t) => (0, string_coerce_js_1.normalizeOptionalString)(t))
                            .filter((t) => Boolean(t))
                        : undefined,
                };
            })();
            const optionSource = typeof cmd?.getOptionValueSource === "function"
                ? (name) => cmd.getOptionValueSource(name)
                : () => undefined;
            const sessionSource = optionSource("session");
            const sessionTargetRaw = (0, string_coerce_js_1.normalizeOptionalString)(opts.session) ?? "";
            const inferredSessionTarget = payload.kind === "agentTurn" ? "isolated" : "main";
            const sessionTarget = sessionSource === "cli" ? sessionTargetRaw || "" : inferredSessionTarget;
            const isCustomSessionTarget = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionTarget).startsWith("session:") &&
                Boolean((0, string_coerce_js_1.normalizeOptionalString)(sessionTarget.slice(8)));
            const isIsolatedLikeSessionTarget = sessionTarget === "isolated" || sessionTarget === "current" || isCustomSessionTarget;
            if (sessionTarget !== "main" && !isIsolatedLikeSessionTarget) {
                throw new Error("--session must be main, isolated, current, or session:<id>");
            }
            if (opts.deleteAfterRun && opts.keepAfterRun) {
                throw new Error("Choose --delete-after-run or --keep-after-run, not both");
            }
            if (sessionTarget === "main" && payload.kind !== "systemEvent") {
                throw new Error("Main jobs require --system-event (systemEvent).");
            }
            if (isIsolatedLikeSessionTarget && payload.kind !== "agentTurn") {
                throw new Error("Isolated/current/custom-session jobs require --message (agentTurn).");
            }
            if ((opts.announce || typeof opts.deliver === "boolean") &&
                (!isIsolatedLikeSessionTarget || payload.kind !== "agentTurn")) {
                throw new Error("--announce/--no-deliver require a non-main agentTurn session target.");
            }
            const accountId = (0, string_coerce_js_1.normalizeOptionalString)(opts.account);
            if (accountId && (!isIsolatedLikeSessionTarget || payload.kind !== "agentTurn")) {
                throw new Error("--account requires a non-main agentTurn job with delivery.");
            }
            const deliveryMode = isIsolatedLikeSessionTarget && payload.kind === "agentTurn"
                ? hasAnnounce
                    ? "announce"
                    : hasNoDeliver
                        ? "none"
                        : "announce"
                : undefined;
            const name = (0, string_coerce_js_1.normalizeOptionalString)(opts.name) ?? "";
            if (!name) {
                throw new Error("--name is required");
            }
            const description = (0, string_coerce_js_1.normalizeOptionalString)(opts.description);
            const sessionKey = (0, string_coerce_js_1.normalizeOptionalString)(opts.sessionKey);
            const params = {
                name,
                description,
                enabled: !opts.disabled,
                deleteAfterRun: opts.deleteAfterRun ? true : opts.keepAfterRun ? false : undefined,
                agentId,
                sessionKey,
                schedule,
                sessionTarget,
                wakeMode,
                payload,
                delivery: deliveryMode
                    ? {
                        mode: deliveryMode,
                        channel: (0, string_coerce_js_1.normalizeOptionalString)(opts.channel),
                        to: (0, string_coerce_js_1.normalizeOptionalString)(opts.to),
                        accountId,
                        bestEffort: opts.bestEffortDeliver ? true : undefined,
                    }
                    : undefined,
            };
            const res = await (0, gateway_rpc_js_1.callGatewayFromCli)("cron.add", opts, params);
            (0, shared_js_1.printCronJson)(res);
            await (0, shared_js_1.warnIfCronSchedulerDisabled)(opts);
        }
        catch (err) {
            (0, shared_js_1.handleCronCliError)(err);
        }
    }));
}
