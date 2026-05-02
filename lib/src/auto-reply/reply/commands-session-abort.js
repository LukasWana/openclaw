"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleAbortTrigger = exports.handleStopCommand = void 0;
const globals_js_1 = require("../../globals.js");
const internal_hooks_js_1 = require("../../hooks/internal-hooks.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const abort_cutoff_js_1 = require("./abort-cutoff.js");
const abort_js_1 = require("./abort.js");
const command_gates_js_1 = require("./command-gates.js");
const commands_session_store_js_1 = require("./commands-session-store.js");
const queue_js_1 = require("./queue.js");
const reply_run_registry_js_1 = require("./reply-run-registry.js");
async function abortEmbeddedPiRunForSession(sessionId) {
    const { abortEmbeddedPiRun } = await Promise.resolve().then(() => __importStar(require("../../agents/pi-embedded-runner/runs.js")));
    abortEmbeddedPiRun(sessionId);
}
function resolveAbortTarget(params) {
    const targetSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.ctx.CommandTargetSessionKey) || params.sessionKey;
    const { entry, key } = (0, abort_js_1.resolveSessionEntryForKey)(params.sessionStore, targetSessionKey);
    if (entry && key) {
        return {
            entry,
            key,
            sessionId: reply_run_registry_js_1.replyRunRegistry.resolveSessionId(key) ?? entry.sessionId,
        };
    }
    if (params.sessionEntry &&
        params.sessionKey &&
        (!targetSessionKey || targetSessionKey === params.sessionKey)) {
        return {
            entry: params.sessionEntry,
            key: params.sessionKey,
            sessionId: reply_run_registry_js_1.replyRunRegistry.resolveSessionId(params.sessionKey) ?? params.sessionEntry.sessionId,
        };
    }
    return {
        entry: undefined,
        key: targetSessionKey,
        sessionId: targetSessionKey ? reply_run_registry_js_1.replyRunRegistry.resolveSessionId(targetSessionKey) : undefined,
    };
}
function resolveAbortCutoffForTarget(params) {
    if (!(0, abort_cutoff_js_1.shouldPersistAbortCutoff)({
        commandSessionKey: params.commandSessionKey,
        targetSessionKey: params.targetSessionKey,
    })) {
        return undefined;
    }
    return (0, abort_cutoff_js_1.resolveAbortCutoffFromContext)(params.ctx);
}
async function applyAbortTarget(params) {
    const { abortTarget } = params;
    if (abortTarget.key) {
        reply_run_registry_js_1.replyRunRegistry.abort(abortTarget.key);
    }
    if (abortTarget.sessionId) {
        await abortEmbeddedPiRunForSession(abortTarget.sessionId);
    }
    const persisted = await (0, commands_session_store_js_1.persistAbortTargetEntry)({
        entry: abortTarget.entry,
        key: abortTarget.key,
        sessionStore: params.sessionStore,
        storePath: params.storePath,
        abortCutoff: params.abortCutoff,
    });
    if (!persisted && params.abortKey) {
        (0, abort_js_1.setAbortMemory)(params.abortKey, true);
    }
}
function buildAbortTargetApplyParams(params, abortTarget) {
    return {
        abortTarget,
        sessionStore: params.sessionStore,
        storePath: params.storePath,
        abortKey: params.command.abortKey,
        abortCutoff: resolveAbortCutoffForTarget({
            ctx: params.ctx,
            commandSessionKey: params.sessionKey,
            targetSessionKey: abortTarget.key,
        }),
    };
}
const handleStopCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    if (params.command.commandBodyNormalized !== "/stop") {
        return null;
    }
    const unauthorizedStop = (0, command_gates_js_1.rejectUnauthorizedCommand)(params, "/stop");
    if (unauthorizedStop) {
        return unauthorizedStop;
    }
    const abortTarget = resolveAbortTarget({
        ctx: params.ctx,
        sessionKey: params.sessionKey,
        sessionEntry: params.sessionEntry,
        sessionStore: params.sessionStore,
    });
    const cleared = (0, queue_js_1.clearSessionQueues)([abortTarget.key, abortTarget.sessionId]);
    if (cleared.followupCleared > 0 || cleared.laneCleared > 0) {
        (0, globals_js_1.logVerbose)(`stop: cleared followups=${cleared.followupCleared} lane=${cleared.laneCleared} keys=${cleared.keys.join(",")}`);
    }
    await applyAbortTarget(buildAbortTargetApplyParams(params, abortTarget));
    // Trigger internal hook for stop command
    const hookEvent = (0, internal_hooks_js_1.createInternalHookEvent)("command", "stop", abortTarget.key ?? params.sessionKey ?? "", {
        sessionEntry: abortTarget.entry,
        sessionId: abortTarget.sessionId,
        commandSource: params.command.surface,
        senderId: params.command.senderId,
    });
    await (0, internal_hooks_js_1.triggerInternalHook)(hookEvent);
    const { stopped } = (0, abort_js_1.stopSubagentsForRequester)({
        cfg: params.cfg,
        requesterSessionKey: abortTarget.key ?? params.sessionKey,
    });
    return { shouldContinue: false, reply: { text: (0, abort_js_1.formatAbortReplyText)(stopped) } };
};
exports.handleStopCommand = handleStopCommand;
const handleAbortTrigger = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    if (!(0, abort_js_1.isAbortTrigger)(params.command.rawBodyNormalized)) {
        return null;
    }
    const unauthorizedAbortTrigger = (0, command_gates_js_1.rejectUnauthorizedCommand)(params, "abort trigger");
    if (unauthorizedAbortTrigger) {
        return unauthorizedAbortTrigger;
    }
    const abortTarget = resolveAbortTarget({
        ctx: params.ctx,
        sessionKey: params.sessionKey,
        sessionEntry: params.sessionEntry,
        sessionStore: params.sessionStore,
    });
    await applyAbortTarget(buildAbortTargetApplyParams(params, abortTarget));
    return { shouldContinue: false, reply: { text: "⚙️ Agent was aborted." } };
};
exports.handleAbortTrigger = handleAbortTrigger;
