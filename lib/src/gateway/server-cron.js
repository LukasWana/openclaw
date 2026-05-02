"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildGatewayCronService = buildGatewayCronService;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const browser_lifecycle_cleanup_js_1 = require("../browser-lifecycle-cleanup.js");
const outbound_send_deps_js_1 = require("../cli/outbound-send-deps.js");
const config_js_1 = require("../config/config.js");
const sessions_js_1 = require("../config/sessions.js");
const paths_js_1 = require("../config/sessions/paths.js");
const delivery_js_1 = require("../cron/delivery.js");
const isolated_agent_js_1 = require("../cron/isolated-agent.js");
const delivery_target_js_1 = require("../cron/isolated-agent/delivery-target.js");
const run_log_js_1 = require("../cron/run-log.js");
const service_js_1 = require("../cron/service.js");
const session_target_js_1 = require("../cron/session-target.js");
const store_js_1 = require("../cron/store.js");
const webhook_url_js_1 = require("../cron/webhook-url.js");
const errors_js_1 = require("../infra/errors.js");
const heartbeat_runner_js_1 = require("../infra/heartbeat-runner.js");
const heartbeat_wake_js_1 = require("../infra/heartbeat-wake.js");
const fetch_guard_js_1 = require("../infra/net/fetch-guard.js");
const ssrf_js_1 = require("../infra/net/ssrf.js");
const deliver_js_1 = require("../infra/outbound/deliver.js");
const system_events_js_1 = require("../infra/system-events.js");
const logging_js_1 = require("../logging.js");
const session_key_js_1 = require("../routing/session-key.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const CRON_WEBHOOK_TIMEOUT_MS = 10000;
function redactWebhookUrl(url) {
    try {
        const parsed = new URL(url);
        return `${parsed.origin}${parsed.pathname}`;
    }
    catch {
        return "<invalid-webhook-url>";
    }
}
function resolveCronWebhookTarget(params) {
    const mode = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.delivery?.mode);
    if (mode === "webhook") {
        const url = (0, webhook_url_js_1.normalizeHttpWebhookUrl)(params.delivery?.to);
        return url ? { url, source: "delivery" } : null;
    }
    if (params.legacyNotify) {
        const legacyUrl = (0, webhook_url_js_1.normalizeHttpWebhookUrl)(params.legacyWebhook);
        if (legacyUrl) {
            return { url: legacyUrl, source: "legacy" };
        }
    }
    return null;
}
function buildCronWebhookHeaders(webhookToken) {
    const headers = {
        "Content-Type": "application/json",
    };
    if (webhookToken) {
        headers.Authorization = `Bearer ${webhookToken}`;
    }
    return headers;
}
async function postCronWebhook(params) {
    const abortController = new AbortController();
    const timeout = setTimeout(() => {
        abortController.abort();
    }, CRON_WEBHOOK_TIMEOUT_MS);
    try {
        const result = await (0, fetch_guard_js_1.fetchWithSsrFGuard)({
            url: params.webhookUrl,
            init: {
                method: "POST",
                headers: buildCronWebhookHeaders(params.webhookToken),
                body: JSON.stringify(params.payload),
                signal: abortController.signal,
            },
        });
        await result.release();
    }
    catch (err) {
        if (err instanceof ssrf_js_1.SsrFBlockedError) {
            params.logger.warn({
                ...params.logContext,
                reason: (0, errors_js_1.formatErrorMessage)(err),
                webhookUrl: redactWebhookUrl(params.webhookUrl),
            }, params.blockedLog);
        }
        else {
            params.logger.warn({
                ...params.logContext,
                err: (0, errors_js_1.formatErrorMessage)(err),
                webhookUrl: redactWebhookUrl(params.webhookUrl),
            }, params.failedLog);
        }
    }
    finally {
        clearTimeout(timeout);
    }
}
function buildGatewayCronService(params) {
    const cronLogger = (0, logging_js_1.getChildLogger)({ module: "cron" });
    const storePath = (0, store_js_1.resolveCronStorePath)(params.cfg.cron?.store);
    const cronEnabled = process.env.OPENCLAW_SKIP_CRON !== "1" && params.cfg.cron?.enabled !== false;
    const findAgentEntry = (cfg, agentId) => Array.isArray(cfg.agents?.list)
        ? cfg.agents.list.find((entry) => entry && typeof entry.id === "string" && (0, session_key_js_1.normalizeAgentId)(entry.id) === agentId)
        : undefined;
    const hasConfiguredAgent = (cfg, agentId) => Boolean(findAgentEntry(cfg, agentId));
    const mergeRuntimeAgentConfig = (runtimeConfig, requestedAgentId) => {
        if (hasConfiguredAgent(runtimeConfig, requestedAgentId)) {
            return runtimeConfig;
        }
        const fallbackAgentEntry = findAgentEntry(params.cfg, requestedAgentId);
        if (!fallbackAgentEntry) {
            return runtimeConfig;
        }
        const startupAgents = params.cfg.agents;
        const runtimeAgents = runtimeConfig.agents;
        return {
            ...runtimeConfig,
            agents: {
                ...startupAgents,
                ...runtimeAgents,
                defaults: {
                    ...startupAgents?.defaults,
                    ...runtimeAgents?.defaults,
                },
                list: [...(runtimeAgents?.list ?? []), fallbackAgentEntry],
            },
        };
    };
    const resolveCronAgent = (requested) => {
        const runtimeConfig = (0, config_js_1.loadConfig)();
        const normalized = typeof requested === "string" && requested.trim() ? (0, session_key_js_1.normalizeAgentId)(requested) : undefined;
        const effectiveConfig = normalized !== undefined ? mergeRuntimeAgentConfig(runtimeConfig, normalized) : runtimeConfig;
        const agentId = normalized !== undefined && hasConfiguredAgent(effectiveConfig, normalized)
            ? normalized
            : (0, agent_scope_js_1.resolveDefaultAgentId)(effectiveConfig);
        return { agentId, cfg: effectiveConfig };
    };
    const resolveCronSessionKey = (params) => {
        const requested = params.requestedSessionKey?.trim();
        if (!requested) {
            return (0, sessions_js_1.resolveAgentMainSessionKey)({
                cfg: params.runtimeConfig,
                agentId: params.agentId,
            });
        }
        const candidate = (0, session_key_js_1.toAgentStoreSessionKey)({
            agentId: params.agentId,
            requestKey: requested,
            mainKey: params.runtimeConfig.session?.mainKey,
        });
        const canonical = (0, sessions_js_1.canonicalizeMainSessionAlias)({
            cfg: params.runtimeConfig,
            agentId: params.agentId,
            sessionKey: candidate,
        });
        if (canonical !== "global") {
            const sessionAgentId = (0, sessions_js_1.resolveAgentIdFromSessionKey)(canonical);
            if ((0, session_key_js_1.normalizeAgentId)(sessionAgentId) !== (0, session_key_js_1.normalizeAgentId)(params.agentId)) {
                return (0, sessions_js_1.resolveAgentMainSessionKey)({
                    cfg: params.runtimeConfig,
                    agentId: params.agentId,
                });
            }
        }
        return canonical;
    };
    const resolveCronWakeTarget = (opts) => {
        const requestedAgentId = typeof opts?.agentId === "string" && opts.agentId.trim()
            ? (0, session_key_js_1.normalizeAgentId)(opts.agentId)
            : undefined;
        const derivedAgentId = requestedAgentId ??
            (opts?.sessionKey
                ? (0, session_key_js_1.normalizeAgentId)((0, sessions_js_1.resolveAgentIdFromSessionKey)(opts.sessionKey))
                : undefined);
        const runtimeConfigBase = (0, config_js_1.loadConfig)();
        const runtimeConfig = derivedAgentId !== undefined
            ? mergeRuntimeAgentConfig(runtimeConfigBase, derivedAgentId)
            : runtimeConfigBase;
        const agentId = derivedAgentId || undefined;
        const sessionKey = opts?.sessionKey && agentId
            ? resolveCronSessionKey({
                runtimeConfig,
                agentId,
                requestedSessionKey: opts.sessionKey,
            })
            : undefined;
        return { runtimeConfig, agentId, sessionKey };
    };
    const defaultAgentId = (0, agent_scope_js_1.resolveDefaultAgentId)(params.cfg);
    const runLogPrune = (0, run_log_js_1.resolveCronRunLogPruneOptions)(params.cfg.cron?.runLog);
    const resolveSessionStorePath = (agentId) => (0, paths_js_1.resolveStorePath)(params.cfg.session?.store, {
        agentId: agentId ?? defaultAgentId,
    });
    const sessionStorePath = resolveSessionStorePath(defaultAgentId);
    const warnedLegacyWebhookJobs = new Set();
    const cron = new service_js_1.CronService({
        storePath,
        cronEnabled,
        cronConfig: params.cfg.cron,
        defaultAgentId,
        resolveSessionStorePath,
        sessionStorePath,
        enqueueSystemEvent: (text, opts) => {
            const { agentId, cfg: runtimeConfig } = resolveCronAgent(opts?.agentId);
            const sessionKey = resolveCronSessionKey({
                runtimeConfig,
                agentId,
                requestedSessionKey: opts?.sessionKey,
            });
            (0, system_events_js_1.enqueueSystemEvent)(text, {
                sessionKey,
                contextKey: opts?.contextKey,
                trusted: opts?.trusted,
            });
        },
        requestHeartbeatNow: (opts) => {
            const { agentId, sessionKey } = resolveCronWakeTarget(opts);
            (0, heartbeat_wake_js_1.requestHeartbeatNow)({
                reason: opts?.reason,
                agentId,
                sessionKey,
            });
        },
        runHeartbeatOnce: async (opts) => {
            const { runtimeConfig, agentId, sessionKey } = resolveCronWakeTarget(opts);
            // Merge cron-supplied heartbeat overrides (e.g. target: "last") with the
            // fully resolved agent heartbeat config so cron-triggered heartbeats
            // respect agent-specific overrides (agents.list[].heartbeat) before
            // falling back to agents.defaults.heartbeat.
            const agentEntry = Array.isArray(runtimeConfig.agents?.list) &&
                runtimeConfig.agents.list.find((entry) => entry && typeof entry.id === "string" && (0, session_key_js_1.normalizeAgentId)(entry.id) === agentId);
            const agentHeartbeat = agentEntry && typeof agentEntry === "object" ? agentEntry.heartbeat : undefined;
            const baseHeartbeat = {
                ...runtimeConfig.agents?.defaults?.heartbeat,
                ...agentHeartbeat,
            };
            const heartbeatOverride = opts?.heartbeat
                ? { ...baseHeartbeat, ...opts.heartbeat }
                : undefined;
            return await (0, heartbeat_runner_js_1.runHeartbeatOnce)({
                cfg: runtimeConfig,
                reason: opts?.reason,
                agentId,
                sessionKey,
                heartbeat: heartbeatOverride,
                deps: { ...params.deps, runtime: runtime_js_1.defaultRuntime },
            });
        },
        runIsolatedAgentJob: async ({ job, message, abortSignal }) => {
            const { agentId, cfg: runtimeConfig } = resolveCronAgent(job.agentId);
            let sessionKey = `cron:${job.id}`;
            if (job.sessionTarget.startsWith("session:")) {
                sessionKey = (0, session_target_js_1.assertSafeCronSessionTargetId)(job.sessionTarget.slice(8));
            }
            try {
                return await (0, isolated_agent_js_1.runCronIsolatedAgentTurn)({
                    cfg: runtimeConfig,
                    deps: params.deps,
                    job,
                    message,
                    abortSignal,
                    agentId,
                    sessionKey,
                    lane: "cron",
                });
            }
            finally {
                await (0, browser_lifecycle_cleanup_js_1.cleanupBrowserSessionsForLifecycleEnd)({
                    sessionKeys: [sessionKey],
                    onWarn: (msg) => cronLogger.warn({ jobId: job.id }, msg),
                });
            }
        },
        sendCronFailureAlert: async ({ job, text, channel, to, mode, accountId }) => {
            const { agentId, cfg: runtimeConfig } = resolveCronAgent(job.agentId);
            const webhookToken = (0, string_coerce_js_1.normalizeOptionalString)(params.cfg.cron?.webhookToken);
            // Webhook mode requires a URL - fail closed if missing
            if (mode === "webhook" && !to) {
                cronLogger.warn({ jobId: job.id }, "cron: failure alert webhook mode requires URL, skipping");
                return;
            }
            if (mode === "webhook" && to) {
                const webhookUrl = (0, webhook_url_js_1.normalizeHttpWebhookUrl)(to);
                if (webhookUrl) {
                    await postCronWebhook({
                        webhookUrl,
                        webhookToken,
                        payload: {
                            jobId: job.id,
                            jobName: job.name,
                            message: text,
                        },
                        logContext: { jobId: job.id },
                        blockedLog: "cron: failure alert webhook blocked by SSRF guard",
                        failedLog: "cron: failure alert webhook failed",
                        logger: cronLogger,
                    });
                }
                else {
                    cronLogger.warn({
                        jobId: job.id,
                        webhookUrl: redactWebhookUrl(to),
                    }, "cron: failure alert webhook URL is invalid, skipping");
                }
                return;
            }
            const target = await (0, delivery_target_js_1.resolveDeliveryTarget)(runtimeConfig, agentId, {
                channel,
                to,
                accountId,
            });
            if (!target.ok) {
                throw target.error;
            }
            await (0, deliver_js_1.deliverOutboundPayloads)({
                cfg: runtimeConfig,
                channel: target.channel,
                to: target.to,
                accountId: target.accountId,
                threadId: target.threadId,
                payloads: [{ text }],
                deps: (0, outbound_send_deps_js_1.createOutboundSendDeps)(params.deps),
            });
        },
        log: (0, logging_js_1.getChildLogger)({ module: "cron", storePath }),
        onEvent: (evt) => {
            params.broadcast("cron", evt, { dropIfSlow: true });
            if (evt.action === "finished") {
                const webhookToken = (0, string_coerce_js_1.normalizeOptionalString)(params.cfg.cron?.webhookToken);
                const legacyWebhook = (0, string_coerce_js_1.normalizeOptionalString)(params.cfg.cron?.webhook);
                const job = cron.getJob(evt.jobId);
                const legacyNotify = job?.notify === true;
                const webhookTarget = resolveCronWebhookTarget({
                    delivery: job?.delivery && typeof job.delivery.mode === "string"
                        ? { mode: job.delivery.mode, to: job.delivery.to }
                        : undefined,
                    legacyNotify,
                    legacyWebhook,
                });
                if (!webhookTarget && job?.delivery?.mode === "webhook") {
                    cronLogger.warn({
                        jobId: evt.jobId,
                        deliveryTo: job.delivery.to,
                    }, "cron: skipped webhook delivery, delivery.to must be a valid http(s) URL");
                }
                if (webhookTarget?.source === "legacy" && !warnedLegacyWebhookJobs.has(evt.jobId)) {
                    warnedLegacyWebhookJobs.add(evt.jobId);
                    cronLogger.warn({
                        jobId: evt.jobId,
                        legacyWebhook: redactWebhookUrl(webhookTarget.url),
                    }, "cron: deprecated notify+cron.webhook fallback in use, migrate to delivery.mode=webhook with delivery.to");
                }
                if (webhookTarget && evt.summary) {
                    void (async () => {
                        await postCronWebhook({
                            webhookUrl: webhookTarget.url,
                            webhookToken,
                            payload: evt,
                            logContext: { jobId: evt.jobId },
                            blockedLog: "cron: webhook delivery blocked by SSRF guard",
                            failedLog: "cron: webhook delivery failed",
                            logger: cronLogger,
                        });
                    })();
                }
                if (evt.status === "error" && job) {
                    const isBestEffort = job.delivery?.bestEffort === true;
                    if (!isBestEffort) {
                        const failureMessage = `Cron job "${job.name}" failed: ${evt.error ?? "unknown error"}`;
                        const failureDest = (0, delivery_js_1.resolveFailureDestination)(job, params.cfg.cron?.failureDestination);
                        if (failureDest) {
                            // Explicit failureDestination configured — use it
                            const failurePayload = {
                                jobId: job.id,
                                jobName: job.name,
                                message: failureMessage,
                                status: evt.status,
                                error: evt.error,
                                runAtMs: evt.runAtMs,
                                durationMs: evt.durationMs,
                                nextRunAtMs: evt.nextRunAtMs,
                            };
                            if (failureDest.mode === "webhook" && failureDest.to) {
                                const webhookUrl = (0, webhook_url_js_1.normalizeHttpWebhookUrl)(failureDest.to);
                                if (webhookUrl) {
                                    void (async () => {
                                        await postCronWebhook({
                                            webhookUrl,
                                            webhookToken,
                                            payload: failurePayload,
                                            logContext: { jobId: evt.jobId },
                                            blockedLog: "cron: failure destination webhook blocked by SSRF guard",
                                            failedLog: "cron: failure destination webhook failed",
                                            logger: cronLogger,
                                        });
                                    })();
                                }
                                else {
                                    cronLogger.warn({
                                        jobId: evt.jobId,
                                        webhookUrl: redactWebhookUrl(failureDest.to),
                                    }, "cron: failure destination webhook URL is invalid, skipping");
                                }
                            }
                            else if (failureDest.mode === "announce") {
                                const { agentId, cfg: runtimeConfig } = resolveCronAgent(job.agentId);
                                void (0, delivery_js_1.sendFailureNotificationAnnounce)(params.deps, runtimeConfig, agentId, job.id, {
                                    channel: failureDest.channel,
                                    to: failureDest.to,
                                    accountId: failureDest.accountId,
                                    sessionKey: job.sessionKey,
                                }, `⚠️ ${failureMessage}`);
                            }
                        }
                        else {
                            // No explicit failureDestination — fall back to primary delivery channel (#60608)
                            const primaryPlan = (0, delivery_js_1.resolveCronDeliveryPlan)(job);
                            if (primaryPlan.mode === "announce" && primaryPlan.requested) {
                                const { agentId, cfg: runtimeConfig } = resolveCronAgent(job.agentId);
                                void (0, delivery_js_1.sendFailureNotificationAnnounce)(params.deps, runtimeConfig, agentId, job.id, {
                                    channel: primaryPlan.channel,
                                    to: primaryPlan.to,
                                    accountId: primaryPlan.accountId,
                                    sessionKey: job.sessionKey,
                                }, `⚠️ ${failureMessage}`);
                            }
                        }
                    }
                }
                const logPath = (0, run_log_js_1.resolveCronRunLogPath)({
                    storePath,
                    jobId: evt.jobId,
                });
                void (0, run_log_js_1.appendCronRunLog)(logPath, {
                    ts: Date.now(),
                    jobId: evt.jobId,
                    action: "finished",
                    status: evt.status,
                    error: evt.error,
                    summary: evt.summary,
                    delivered: evt.delivered,
                    deliveryStatus: evt.deliveryStatus,
                    deliveryError: evt.deliveryError,
                    sessionId: evt.sessionId,
                    sessionKey: evt.sessionKey,
                    runAtMs: evt.runAtMs,
                    durationMs: evt.durationMs,
                    nextRunAtMs: evt.nextRunAtMs,
                    model: evt.model,
                    provider: evt.provider,
                    usage: evt.usage,
                }, runLogPrune).catch((err) => {
                    cronLogger.warn({ err: String(err), logPath }, "cron: run log append failed");
                });
            }
        },
    });
    return { cron, storePath, cronEnabled };
}
