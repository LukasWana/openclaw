"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPluginApprovalHandlers = createPluginApprovalHandlers;
const node_crypto_1 = require("node:crypto");
const plugin_approvals_js_1 = require("../../infra/plugin-approvals.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const index_js_1 = require("../protocol/index.js");
const approval_shared_js_1 = require("./approval-shared.js");
function createPluginApprovalHandlers(manager, opts) {
    return {
        "plugin.approval.list": async ({ respond }) => {
            respond(true, manager.listPendingRecords().map((record) => ({
                id: record.id,
                request: record.request,
                createdAtMs: record.createdAtMs,
                expiresAtMs: record.expiresAtMs,
            })), undefined);
        },
        "plugin.approval.request": async ({ params, client, respond, context }) => {
            if (!(0, index_js_1.validatePluginApprovalRequestParams)(params)) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid plugin.approval.request params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validatePluginApprovalRequestParams.errors)}`));
                return;
            }
            const p = params;
            const twoPhase = p.twoPhase === true;
            const timeoutMs = Math.min(typeof p.timeoutMs === "number" ? p.timeoutMs : plugin_approvals_js_1.DEFAULT_PLUGIN_APPROVAL_TIMEOUT_MS, plugin_approvals_js_1.MAX_PLUGIN_APPROVAL_TIMEOUT_MS);
            const normalizeTrimmedString = (value) => (0, string_coerce_js_1.normalizeOptionalString)(value) || null;
            const request = {
                pluginId: p.pluginId ?? null,
                title: p.title,
                description: p.description,
                severity: p.severity ?? null,
                toolName: p.toolName ?? null,
                toolCallId: p.toolCallId ?? null,
                agentId: p.agentId ?? null,
                sessionKey: p.sessionKey ?? null,
                turnSourceChannel: normalizeTrimmedString(p.turnSourceChannel),
                turnSourceTo: normalizeTrimmedString(p.turnSourceTo),
                turnSourceAccountId: normalizeTrimmedString(p.turnSourceAccountId),
                turnSourceThreadId: p.turnSourceThreadId ?? null,
            };
            // Always server-generate the ID — never accept plugin-provided IDs.
            // Kind-prefix so /approve routing can distinguish plugin vs exec IDs deterministically.
            const record = manager.create(request, timeoutMs, `plugin:${(0, node_crypto_1.randomUUID)()}`);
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
                requestEventName: "plugin.approval.requested",
                requestEvent,
                twoPhase,
                deliverRequest: () => {
                    if (!opts?.forwarder?.handlePluginApprovalRequested) {
                        return false;
                    }
                    return opts.forwarder.handlePluginApprovalRequested(requestEvent).catch((err) => {
                        context.logGateway?.error?.(`plugin approvals: forward request failed: ${String(err)}`);
                        return false;
                    });
                },
            });
        },
        "plugin.approval.waitDecision": async ({ params, respond }) => {
            await (0, approval_shared_js_1.handleApprovalWaitDecision)({
                manager,
                inputId: params.id,
                respond,
            });
        },
        "plugin.approval.resolve": async ({ params, respond, client, context }) => {
            if (!(0, index_js_1.validatePluginApprovalResolveParams)(params)) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid plugin.approval.resolve params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validatePluginApprovalResolveParams.errors)}`));
                return;
            }
            const p = params;
            if (!(0, approval_shared_js_1.isApprovalDecision)(p.decision)) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "invalid decision"));
                return;
            }
            await (0, approval_shared_js_1.handleApprovalResolve)({
                manager,
                inputId: p.id,
                decision: p.decision,
                respond,
                context,
                client,
                exposeAmbiguousPrefixError: false,
                resolvedEventName: "plugin.approval.resolved",
                buildResolvedEvent: ({ approvalId, decision, resolvedBy, snapshot, nowMs }) => ({
                    id: approvalId,
                    decision,
                    resolvedBy,
                    ts: nowMs,
                    request: snapshot.request,
                }),
                forwardResolved: (resolvedEvent) => opts?.forwarder?.handlePluginApprovalResolved?.(resolvedEvent),
                forwardResolvedErrorLabel: "plugin approvals: forward resolve failed",
            });
        },
    };
}
