"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRuntimeEvents = createRuntimeEvents;
const agent_events_js_1 = require("../../infra/agent-events.js");
const transcript_events_js_1 = require("../../sessions/transcript-events.js");
function createRuntimeEvents() {
    return {
        onAgentEvent: agent_events_js_1.onAgentEvent,
        onSessionTranscriptUpdate: transcript_events_js_1.onSessionTranscriptUpdate,
    };
}
