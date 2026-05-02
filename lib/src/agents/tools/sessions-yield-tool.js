"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSessionsYieldTool = createSessionsYieldTool;
const typebox_1 = require("@sinclair/typebox");
const common_js_1 = require("./common.js");
const SessionsYieldToolSchema = typebox_1.Type.Object({
    message: typebox_1.Type.Optional(typebox_1.Type.String()),
});
function createSessionsYieldTool(opts) {
    return {
        label: "Yield",
        name: "sessions_yield",
        description: "End your current turn. Use after spawning subagents to receive their results as the next message.",
        parameters: SessionsYieldToolSchema,
        execute: async (_toolCallId, args) => {
            const params = args;
            const message = (0, common_js_1.readStringParam)(params, "message") || "Turn yielded.";
            if (!opts?.sessionId) {
                return (0, common_js_1.jsonResult)({ status: "error", error: "No session context" });
            }
            if (!opts?.onYield) {
                return (0, common_js_1.jsonResult)({ status: "error", error: "Yield not supported in this context" });
            }
            await opts.onYield(message);
            return (0, common_js_1.jsonResult)({ status: "yielded", message });
        },
    };
}
