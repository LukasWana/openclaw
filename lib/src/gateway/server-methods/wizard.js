"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.wizardHandlers = void 0;
const node_crypto_1 = require("node:crypto");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const session_js_1 = require("../../wizard/session.js");
const index_js_1 = require("../protocol/index.js");
const ws_log_js_1 = require("../ws-log.js");
const validation_js_1 = require("./validation.js");
function readWizardStatus(session) {
    return {
        status: session.getStatus(),
        error: session.getError(),
    };
}
function findWizardSessionOrRespond(params) {
    const session = params.context.wizardSessions.get(params.sessionId);
    if (!session) {
        params.respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "wizard not found"));
        return null;
    }
    return session;
}
exports.wizardHandlers = {
    "wizard.start": async ({ params, respond, context }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateWizardStartParams, "wizard.start", respond)) {
            return;
        }
        const running = context.findRunningWizard();
        if (running) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, "wizard already running"));
            return;
        }
        const sessionId = (0, node_crypto_1.randomUUID)();
        const opts = {
            mode: params.mode,
            workspace: (0, string_coerce_js_1.readStringValue)(params.workspace),
        };
        const session = new session_js_1.WizardSession((prompter) => context.wizardRunner(opts, runtime_js_1.defaultRuntime, prompter));
        context.wizardSessions.set(sessionId, session);
        const result = await session.next();
        if (result.done) {
            context.purgeWizardSession(sessionId);
        }
        respond(true, { sessionId, ...result }, undefined);
    },
    "wizard.next": async ({ params, respond, context }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateWizardNextParams, "wizard.next", respond)) {
            return;
        }
        const sessionId = params.sessionId;
        const session = findWizardSessionOrRespond({ context, respond, sessionId });
        if (!session) {
            return;
        }
        const answer = params.answer;
        if (answer) {
            if (session.getStatus() !== "running") {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "wizard not running"));
                return;
            }
            try {
                await session.answer(answer.stepId ?? "", answer.value);
            }
            catch (err) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, (0, ws_log_js_1.formatForLog)(err)));
                return;
            }
        }
        const result = await session.next();
        if (result.done) {
            context.purgeWizardSession(sessionId);
        }
        respond(true, result, undefined);
    },
    "wizard.cancel": ({ params, respond, context }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateWizardCancelParams, "wizard.cancel", respond)) {
            return;
        }
        const sessionId = params.sessionId;
        const session = findWizardSessionOrRespond({ context, respond, sessionId });
        if (!session) {
            return;
        }
        session.cancel();
        const status = readWizardStatus(session);
        context.wizardSessions.delete(sessionId);
        respond(true, status, undefined);
    },
    "wizard.status": ({ params, respond, context }) => {
        if (!(0, validation_js_1.assertValidParams)(params, index_js_1.validateWizardStatusParams, "wizard.status", respond)) {
            return;
        }
        const sessionId = params.sessionId;
        const session = findWizardSessionOrRespond({ context, respond, sessionId });
        if (!session) {
            return;
        }
        const status = readWizardStatus(session);
        if (status.status !== "running") {
            context.wizardSessions.delete(sessionId);
        }
        respond(true, status, undefined);
    },
};
