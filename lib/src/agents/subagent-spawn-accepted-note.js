"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SUBAGENT_SPAWN_SESSION_ACCEPTED_NOTE = exports.SUBAGENT_SPAWN_ACCEPTED_NOTE = void 0;
exports.resolveSubagentSpawnAcceptedNote = resolveSubagentSpawnAcceptedNote;
const session_key_js_1 = require("../routing/session-key.js");
exports.SUBAGENT_SPAWN_ACCEPTED_NOTE = "Auto-announce is push-based. After spawning children, do NOT call sessions_list, sessions_history, exec sleep, or any polling tool. Wait for completion events to arrive as user messages, track expected child session keys, and only send your final answer after ALL expected completions arrive. If a child completion event arrives AFTER your final answer, reply ONLY with NO_REPLY.";
exports.SUBAGENT_SPAWN_SESSION_ACCEPTED_NOTE = "thread-bound session stays active after this task; continue in-thread for follow-ups.";
function resolveSubagentSpawnAcceptedNote(params) {
    if (params.spawnMode === "session") {
        return exports.SUBAGENT_SPAWN_SESSION_ACCEPTED_NOTE;
    }
    return (0, session_key_js_1.isCronSessionKey)(params.agentSessionKey) ? undefined : exports.SUBAGENT_SPAWN_ACCEPTED_NOTE;
}
