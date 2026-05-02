"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createExecApprovalHandlers = createExecApprovalHandlers;
const exec_approval_command_display_js_1 = require("../../infra/exec-approval-command-display.js");
const exec_approvals_js_1 = require("../../infra/exec-approvals.js");
const system_run_approval_binding_js_1 = require("../../infra/system-run-approval-binding.js");
const system_run_approval_context_js_1 = require("../../infra/system-run-approval-context.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const index_js_1 = require("../protocol/index.js");
const approval_shared_js_1 = require("./approval-shared.js");
const APPROVAL_ALLOW_ALWAYS_UNAVAILABLE_DETAILS = {
    reason: "APPROVAL_ALLOW_ALWAYS_UNAVAILABLE",
};
const RESERVED_PLUGIN_APPROVAL_ID_PREFIX = "plugin:";
function createExecApprovalHandlers(manager, opts) {
    return {
        "exec.approval.get": async ({ params, respond }) => {
            if (!(0, index_js_1.validateExecApprovalGetParams)(params)) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid exec.approval.get params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateExecApprovalGetParams.errors)}`));
                return;
            }
            const p = params;
            const resolved = (0, approval_shared_js_1.resolvePendingApprovalRecord)({
                manager,
                inputId: p.id,
                exposeAmbiguousPrefixError: true,
            });
            if (!resolved.ok) {
                (0, approval_shared_js_1.respondPendingApprovalLookupError)({ respond, response: resolved.response });
                return;
            }
            const { commandText, commandPreview } = (0, exec_approval_command_display_js_1.resolveExecApprovalCommandDisplay)(resolved.snapshot.request);
            respond(true, {
                id: resolved.approvalId,
                commandText,
                commandPreview,
                allowedDecisions: (0, exec_approvals_js_1.resolveExecApprovalRequestAllowedDecisions)(resolved.snapshot.request),
                host: resolved.snapshot.request.host ?? null,
                nodeId: resolved.snapshot.request.nodeId ?? null,
                agentId: resolved.snapshot.request.agentId ?? null,
                expiresAtMs: resolved.snapshot.expiresAtMs,
            }, undefined);
        },
        "exec.approval.list": async ({ respond }) => {
            respond(true, manager.listPendingRecords().map((record) => ({
                id: record.id,
                request: record.request,
                createdAtMs: record.createdAtMs,
                expiresAtMs: record.expiresAtMs,
            })), undefined);
        },
        "exec.approval.request": async ({ params, respond, context, client }) => {
            if (!(0, index_js_1.validateExecApprovalRequestParams)(params)) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid exec.approval.request params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateExecApprovalRequestParams.errors)}`));
                return;
            }
            const p = params;
            const twoPhase = p.twoPhase === true;
            const timeoutMs = typeof p.timeoutMs === "number" ? p.timeoutMs : exec_approvals_js_1.DEFAULT_EXEC_APPROVAL_TIMEOUT_MS;
            const explicitId = (0, string_coerce_js_1.normalizeOptionalString)(p.id) ?? null;
            const host = (0, string_coerce_js_1.normalizeOptionalString)(p.host) ?? "";
            const nodeId = (0, string_coerce_js_1.normalizeOptionalString)(p.nodeId) ?? "";
            const approvalContext = (0, system_run_approval_context_js_1.resolveSystemRunApprovalRequestContext)({
                host,
                command: p.command,
                commandArgv: p.commandArgv,
                systemRunPlan: p.systemRunPlan,
                cwd: p.cwd,
                agentId: p.agentId,
                sessionKey: p.sessionKey,
            });
            const effectiveCommandArgv = approvalContext.commandArgv;
            const effectiveCwd = approvalContext.cwd;
            const effectiveAgentId = approvalContext.agentId;
            const effectiveSessionKey = approvalContext.sessionKey;
            const effectiveCommandText = approvalContext.commandText;
            if (host === "node" && !nodeId) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "nodeId is required for host=node"));
                return;
            }
            if (host === "node" && !approvalContext.plan) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "systemRunPlan is required for host=node"));
                return;
            }
            if (!effectiveCommandText) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "command is required"));
                return;
            }
            if (explicitId?.startsWith(RESERVED_PLUGIN_APPROVAL_ID_PREFIX)) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `approval ids starting with ${RESERVED_PLUGIN_APPROVAL_ID_PREFIX} are reserved`));
                return;
            }
            if (host === "node" &&
                (!Array.isArray(effectiveCommandArgv) || effectiveCommandArgv.length === 0)) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "commandArgv is required for host=node"));
                return;
            }
            const envBinding = (0, system_run_approval_binding_js_1.buildSystemRunApprovalEnvBinding)(p.env);
            const systemRunBinding = host === "node"
                ? (0, system_run_approval_binding_js_1.buildSystemRunApprovalBinding)({
                    argv: effectiveCommandArgv,
                    cwd: effectiveCwd,
                    agentId: effectiveAgentId,
                    sessionKey: effectiveSessionKey,
                    env: p.env,
                })
                : null;
            if (explicitId && manager.getSnapshot(explicitId)) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "approval id already pending"));
                return;
            }
            const request = {
                command: (0, exec_approval_command_display_js_1.sanitizeExecApprovalDisplayText)(effectiveCommandText),
                commandPreview: host === "node" || !approvalContext.commandPreview
                    ? undefined
                    : (0, exec_approval_command_display_js_1.sanitizeExecApprovalDisplayText)(approvalContext.commandPreview),
                commandArgv: host === "node" ? undefined : effectiveCommandArgv,
                envKeys: envBinding.envKeys.length > 0 ? envBinding.envKeys : undefined,
                systemRunBinding: systemRunBinding?.binding ?? null,
                systemRunPlan: approvalContext.plan,
                cwd: effectiveCwd ?? null,
                nodeId: host === "node" ? nodeId : null,
                host: host || null,
                security: p.security ?? null,
                ask: p.ask ?? null,
                allowedDecisions: (0, exec_approvals_js_1.resolveExecApprovalAllowedDecisions)({ ask: p.ask ?? null }),
                agentId: effectiveAgentId ?? null,
                resolvedPath: p.resolvedPath ?? null,
                sessionKey: effectiveSessionKey ?? null,
                turnSourceChannel: (0, string_coerce_js_1.normalizeOptionalString)(p.turnSourceChannel) ?? null,
                turnSourceTo: (0, string_coerce_js_1.normalizeOptionalString)(p.turnSourceTo) ?? null,
                turnSourceAccountId: (0, string_coerce_js_1.normalizeOptionalString)(p.turnSourceAccountId) ?? null,
                turnSourceThreadId: p.turnSourceThreadId ?? null,
            };
            const record = manager.create(request, timeoutMs, explicitId);
            record.requestedByConnId = client?.connId ?? null;
            record.requestedByDeviceId = client?.connect?.device?.id ?? null;
            record.requestedByClientId = client?.connect?.client?.id ?? null;
            // Use register() to synchronously add to pending map before sending any response.
            // This ensures the approval ID is valid immediately after the "accepted" response.
            let decisionPromise;
            try {
                decisionPromise = manager.register(record, timeoutMs);
            }
            catch (err) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `registration failed: ${String(err)}`));
                return;
            }
            const requestEvent = {
                id: record.id,
                request: record.request,
                createdAtMs: record.createdAtMs,
                expiresAtMs: record.expiresAtMs,
            };
            await (0, approval_shared_js_1.handlePendingApprovalRequest)({
                manager,
                record,
                decisionPromise,
                respond,
                context,
                clientConnId: client?.connId,
                requestEventName: "exec.approval.requested",
                requestEvent,
                twoPhase,
                deliverRequest: () => {
                    const deliveryTasks = [];
                    if (opts?.forwarder) {
                        deliveryTasks.push(opts.forwarder.handleRequested(requestEvent).catch((err) => {
                            context.logGateway?.error?.(`exec approvals: forward request failed: ${String(err)}`);
                            return false;
                        }));
                    }
                    if (opts?.iosPushDelivery?.handleRequested) {
                        deliveryTasks.push(opts.iosPushDelivery.handleRequested(requestEvent).catch((err) => {
                            context.logGateway?.error?.(`exec approvals: iOS push request failed: ${String(err)}`);
                            return false;
                        }));
                    }
                    if (deliveryTasks.length === 0) {
                        return false;
                    }
                    return (async () => {
                        let delivered = false;
                        for (const task of deliveryTasks) {
                            delivered = (await task) || delivered;
                        }
                        return delivered;
                    })();
                },
                afterDecision: async (decision) => {
                    if (decision === null) {
                        await opts?.iosPushDelivery?.handleExpired?.(requestEvent);
                    }
                },
                afterDecisionErrorLabel: "exec approvals: iOS push expire failed",
            });
        },
        "exec.approval.waitDecision": async ({ params, respond }) => {
            await (0, approval_shared_js_1.handleApprovalWaitDecision)({
                manager,
                inputId: params.id,
                respond,
            });
        },
        "exec.approval.resolve": async ({ params, respond, client, context }) => {
            if (!(0, index_js_1.validateExecApprovalResolveParams)(params)) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid exec.approval.resolve params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateExecApprovalResolveParams.errors)}`));
                return;
            }
            const p = params;
            if (!(0, approval_shared_js_1.isApprovalDecision)(p.decision)) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "invalid decision"));
                return;
            }
            const decision = p.decision;
            await (0, approval_shared_js_1.handleApprovalResolve)({
                manager,
                inputId: p.id,
                decision,
                respond,
                context,
                client,
                exposeAmbiguousPrefixError: true,
                validateDecision: (snapshot) => {
                    const allowedDecisions = (0, exec_approvals_js_1.resolveExecApprovalRequestAllowedDecisions)(snapshot.request);
                    return allowedDecisions.includes(decision)
                        ? null
                        : {
                            message: "allow-always is unavailable because the effective policy requires approval every time",
                            details: APPROVAL_ALLOW_ALWAYS_UNAVAILABLE_DETAILS,
                        };
                },
                resolvedEventName: "exec.approval.resolved",
                buildResolvedEvent: ({ approvalId, decision, resolvedBy, snapshot, nowMs }) => ({
                    id: approvalId,
                    decision,
                    resolvedBy,
                    ts: nowMs,
                    request: snapshot.request,
                }),
                forwardResolved: (resolvedEvent) => opts?.forwarder?.handleResolved(resolvedEvent),
                forwardResolvedErrorLabel: "exec approvals: forward resolve failed",
                extraResolvedHandlers: opts?.iosPushDelivery?.handleResolved
                    ? [
                        {
                            run: (resolvedEvent) => opts.iosPushDelivery.handleResolved(resolvedEvent),
                            errorLabel: "exec approvals: iOS push resolve failed",
                        },
                    ]
                    : undefined,
            });
        },
    };
}
