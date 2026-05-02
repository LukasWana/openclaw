"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SUBAGENT_ENDED_OUTCOME_DELETED = exports.SUBAGENT_ENDED_OUTCOME_RESET = exports.SUBAGENT_ENDED_OUTCOME_KILLED = exports.SUBAGENT_ENDED_OUTCOME_TIMEOUT = exports.SUBAGENT_ENDED_OUTCOME_ERROR = exports.SUBAGENT_ENDED_OUTCOME_OK = exports.SUBAGENT_ENDED_REASON_SESSION_DELETE = exports.SUBAGENT_ENDED_REASON_SESSION_RESET = exports.SUBAGENT_ENDED_REASON_KILLED = exports.SUBAGENT_ENDED_REASON_ERROR = exports.SUBAGENT_ENDED_REASON_COMPLETE = exports.SUBAGENT_TARGET_KIND_ACP = exports.SUBAGENT_TARGET_KIND_SUBAGENT = void 0;
exports.resolveSubagentSessionEndedOutcome = resolveSubagentSessionEndedOutcome;
exports.SUBAGENT_TARGET_KIND_SUBAGENT = "subagent";
exports.SUBAGENT_TARGET_KIND_ACP = "acp";
exports.SUBAGENT_ENDED_REASON_COMPLETE = "subagent-complete";
exports.SUBAGENT_ENDED_REASON_ERROR = "subagent-error";
exports.SUBAGENT_ENDED_REASON_KILLED = "subagent-killed";
exports.SUBAGENT_ENDED_REASON_SESSION_RESET = "session-reset";
exports.SUBAGENT_ENDED_REASON_SESSION_DELETE = "session-delete";
exports.SUBAGENT_ENDED_OUTCOME_OK = "ok";
exports.SUBAGENT_ENDED_OUTCOME_ERROR = "error";
exports.SUBAGENT_ENDED_OUTCOME_TIMEOUT = "timeout";
exports.SUBAGENT_ENDED_OUTCOME_KILLED = "killed";
exports.SUBAGENT_ENDED_OUTCOME_RESET = "reset";
exports.SUBAGENT_ENDED_OUTCOME_DELETED = "deleted";
function resolveSubagentSessionEndedOutcome(reason) {
    if (reason === exports.SUBAGENT_ENDED_REASON_SESSION_RESET) {
        return exports.SUBAGENT_ENDED_OUTCOME_RESET;
    }
    return exports.SUBAGENT_ENDED_OUTCOME_DELETED;
}
