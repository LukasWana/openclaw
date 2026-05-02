"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.APPROVAL_NOT_FOUND_DETAILS = void 0;
exports.isApprovalDecision = isApprovalDecision;
exports.respondUnknownOrExpiredApproval = respondUnknownOrExpiredApproval;
exports.resolvePendingApprovalRecord = resolvePendingApprovalRecord;
exports.respondPendingApprovalLookupError = respondPendingApprovalLookupError;
exports.handleApprovalWaitDecision = handleApprovalWaitDecision;
exports.handlePendingApprovalRequest = handlePendingApprovalRequest;
exports.handleApprovalResolve = handleApprovalResolve;
const approval_turn_source_js_1 = require("../../infra/approval-turn-source.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const index_js_1 = require("../protocol/index.js");
exports.APPROVAL_NOT_FOUND_DETAILS = {
    reason: index_js_1.ErrorCodes.APPROVAL_NOT_FOUND,
};
function isPromiseLike(value) {
    return typeof value === "object" && value !== null && "then" in value;
}
function isApprovalDecision(value) {
    return value === "allow-once" || value === "allow-always" || value === "deny";
}
function respondUnknownOrExpiredApproval(respond) {
    respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "unknown or expired approval id", {
        details: exports.APPROVAL_NOT_FOUND_DETAILS,
    }));
}
function resolvePendingApprovalLookupError(params) {
    if (params.resolvedId.kind === "none") {
        return "missing";
    }
    if (params.resolvedId.kind === "ambiguous" && !params.exposeAmbiguousPrefixError) {
        return "missing";
    }
    return {
        code: index_js_1.ErrorCodes.INVALID_REQUEST,
        message: "ambiguous approval id prefix; use the full id",
    };
}
function resolvePendingApprovalRecord(params) {
    const resolvedId = params.manager.lookupPendingId(params.inputId);
    if (resolvedId.kind !== "exact" && resolvedId.kind !== "prefix") {
        return {
            ok: false,
            response: resolvePendingApprovalLookupError({
                resolvedId,
                exposeAmbiguousPrefixError: params.exposeAmbiguousPrefixError,
            }),
        };
    }
    const snapshot = params.manager.getSnapshot(resolvedId.id);
    if (!snapshot || snapshot.resolvedAtMs !== undefined) {
        return { ok: false, response: "missing" };
    }
    return { ok: true, approvalId: resolvedId.id, snapshot };
}
function respondPendingApprovalLookupError(params) {
    if (params.response === "missing") {
        respondUnknownOrExpiredApproval(params.respond);
        return;
    }
    params.respond(false, undefined, (0, index_js_1.errorShape)(params.response.code, params.response.message));
}
async function handleApprovalWaitDecision(params) {
    const id = (0, string_coerce_js_1.normalizeOptionalString)(params.inputId) ?? "";
    if (!id) {
        params.respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "id is required"));
        return;
    }
    const decisionPromise = params.manager.awaitDecision(id);
    if (!decisionPromise) {
        params.respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "approval expired or not found"));
        return;
    }
    const snapshot = params.manager.getSnapshot(id);
    const decision = await decisionPromise;
    params.respond(true, {
        id,
        decision,
        createdAtMs: snapshot?.createdAtMs,
        expiresAtMs: snapshot?.expiresAtMs,
    }, undefined);
}
async function handlePendingApprovalRequest(params) {
    params.context.broadcast(params.requestEventName, params.requestEvent, { dropIfSlow: true });
    const hasApprovalClients = params.context.hasExecApprovalClients?.(params.clientConnId) ?? false;
    const hasTurnSourceRoute = (0, approval_turn_source_js_1.hasApprovalTurnSourceRoute)({
        turnSourceChannel: params.record.request.turnSourceChannel,
        turnSourceAccountId: params.record.request.turnSourceAccountId,
    });
    const deliveredResult = params.deliverRequest();
    const delivered = isPromiseLike(deliveredResult) ? await deliveredResult : deliveredResult;
    if (!hasApprovalClients && !hasTurnSourceRoute && !delivered) {
        params.manager.expire(params.record.id, "no-approval-route");
        params.respond(true, {
            id: params.record.id,
            decision: null,
            createdAtMs: params.record.createdAtMs,
            expiresAtMs: params.record.expiresAtMs,
        }, undefined);
        return;
    }
    if (params.twoPhase) {
        params.respond(true, {
            status: "accepted",
            id: params.record.id,
            createdAtMs: params.record.createdAtMs,
            expiresAtMs: params.record.expiresAtMs,
        }, undefined);
    }
    const decision = await params.decisionPromise;
    if (params.afterDecision) {
        try {
            await params.afterDecision(decision, params.requestEvent);
        }
        catch (err) {
            params.context.logGateway?.error?.(`${params.afterDecisionErrorLabel ?? "approval follow-up failed"}: ${String(err)}`);
        }
    }
    params.respond(true, {
        id: params.record.id,
        decision,
        createdAtMs: params.record.createdAtMs,
        expiresAtMs: params.record.expiresAtMs,
    }, undefined);
}
async function handleApprovalResolve(params) {
    const resolved = resolvePendingApprovalRecord({
        manager: params.manager,
        inputId: params.inputId,
        exposeAmbiguousPrefixError: params.exposeAmbiguousPrefixError,
    });
    if (!resolved.ok) {
        respondPendingApprovalLookupError({ respond: params.respond, response: resolved.response });
        return;
    }
    const validationError = params.validateDecision?.(resolved.snapshot);
    if (validationError) {
        params.respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, validationError.message, validationError.details ? { details: validationError.details } : undefined));
        return;
    }
    const resolvedBy = params.client?.connect?.client?.displayName ?? params.client?.connect?.client?.id ?? null;
    const ok = params.manager.resolve(resolved.approvalId, params.decision, resolvedBy);
    if (!ok) {
        respondUnknownOrExpiredApproval(params.respond);
        return;
    }
    const resolvedEvent = params.buildResolvedEvent({
        approvalId: resolved.approvalId,
        decision: params.decision,
        resolvedBy,
        snapshot: resolved.snapshot,
        nowMs: Date.now(),
    });
    params.context.broadcast(params.resolvedEventName, resolvedEvent, { dropIfSlow: true });
    const followUps = [
        params.forwardResolved
            ? {
                run: params.forwardResolved,
                errorLabel: params.forwardResolvedErrorLabel ?? "approval resolve follow-up failed",
            }
            : null,
        ...(params.extraResolvedHandlers ?? []),
    ].filter((entry) => Boolean(entry));
    for (const followUp of followUps) {
        try {
            await followUp.run(resolvedEvent);
        }
        catch (err) {
            params.context.logGateway?.error?.(`${followUp.errorLabel}: ${String(err)}`);
        }
    }
    params.respond(true, { ok: true }, undefined);
}
