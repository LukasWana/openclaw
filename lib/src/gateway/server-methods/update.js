"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateHandlers = void 0;
const config_js_1 = require("../../config/config.js");
const sessions_js_1 = require("../../config/sessions.js");
const openclaw_root_js_1 = require("../../infra/openclaw-root.js");
const restart_sentinel_js_1 = require("../../infra/restart-sentinel.js");
const restart_js_1 = require("../../infra/restart.js");
const update_channels_js_1 = require("../../infra/update-channels.js");
const update_runner_js_1 = require("../../infra/update-runner.js");
const control_plane_audit_js_1 = require("../control-plane-audit.js");
const index_js_1 = require("../protocol/index.js");
const restart_request_js_1 = require("./restart-request.js");
const validation_js_1 = require("./validation.js");
exports.updateHandlers = {
    "update.run": async ({ params, respond, client, context }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateUpdateRunParams, "update.run", respond)) {
            return;
        }
        const actor = (0, control_plane_audit_js_1.resolveControlPlaneActor)(client);
        const { sessionKey, deliveryContext: requestedDeliveryContext, threadId: requestedThreadId, note, restartDelayMs, } = (0, restart_request_js_1.parseRestartRequestParams)(params);
        const { deliveryContext: sessionDeliveryContext, threadId: sessionThreadId } = (0, sessions_js_1.extractDeliveryInfo)(sessionKey);
        const deliveryContext = requestedDeliveryContext ?? sessionDeliveryContext;
        const threadId = requestedThreadId ?? sessionThreadId;
        const timeoutMsRaw = params.timeoutMs;
        const timeoutMs = typeof timeoutMsRaw === "number" && Number.isFinite(timeoutMsRaw)
            ? Math.max(1000, Math.floor(timeoutMsRaw))
            : undefined;
        let result;
        try {
            const config = (0, config_js_1.loadConfig)();
            const configChannel = (0, update_channels_js_1.normalizeUpdateChannel)(config.update?.channel);
            const root = (await (0, openclaw_root_js_1.resolveOpenClawPackageRoot)({
                moduleUrl: import.meta.url,
                argv1: process.argv[1],
                cwd: process.cwd(),
            })) ?? process.cwd();
            result = await (0, update_runner_js_1.runGatewayUpdate)({
                timeoutMs,
                cwd: root,
                argv1: process.argv[1],
                channel: configChannel ?? undefined,
            });
        }
        catch (err) {
            result = {
                status: "error",
                mode: "unknown",
                reason: String(err),
                steps: [],
                durationMs: 0,
            };
        }
        const payload = {
            kind: "update",
            status: result.status,
            ts: Date.now(),
            sessionKey,
            deliveryContext,
            threadId,
            message: note ?? null,
            doctorHint: (0, restart_sentinel_js_1.formatDoctorNonInteractiveHint)(),
            stats: {
                mode: result.mode,
                root: result.root ?? undefined,
                before: result.before ?? null,
                after: result.after ?? null,
                steps: result.steps.map((step) => ({
                    name: step.name,
                    command: step.command,
                    cwd: step.cwd,
                    durationMs: step.durationMs,
                    log: {
                        stdoutTail: step.stdoutTail ?? null,
                        stderrTail: step.stderrTail ?? null,
                        exitCode: step.exitCode ?? null,
                    },
                })),
                reason: result.reason ?? null,
                durationMs: result.durationMs,
            },
        };
        let sentinelPath = null;
        try {
            sentinelPath = await (0, restart_sentinel_js_1.writeRestartSentinel)(payload);
        }
        catch {
            sentinelPath = null;
        }
        // Only restart the gateway when the update actually succeeded.
        // Restarting after a failed update leaves the process in a broken state
        // (corrupted node_modules, partial builds) and causes a crash loop.
        const restart = result.status === "ok"
            ? (0, restart_js_1.scheduleGatewaySigusr1Restart)({
                delayMs: restartDelayMs,
                reason: "update.run",
                audit: {
                    actor: actor.actor,
                    deviceId: actor.deviceId,
                    clientIp: actor.clientIp,
                    changedPaths: [],
                },
            })
            : null;
        context?.logGateway?.info(`update.run completed ${(0, control_plane_audit_js_1.formatControlPlaneActor)(actor)} changedPaths=<n/a> restartReason=update.run status=${result.status}`);
        if (restart?.coalesced) {
            context?.logGateway?.warn(`update.run restart coalesced ${(0, control_plane_audit_js_1.formatControlPlaneActor)(actor)} delayMs=${restart.delayMs}`);
        }
        respond(true, {
            ok: result.status !== "error",
            result,
            restart,
            sentinel: {
                path: sentinelPath,
                payload,
            },
        }, undefined);
    },
};
