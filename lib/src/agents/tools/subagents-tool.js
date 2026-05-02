"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSubagentsTool = createSubagentsTool;
const typebox_1 = require("@sinclair/typebox");
const config_js_1 = require("../../config/config.js");
const typebox_js_1 = require("../schema/typebox.js");
const subagent_control_js_1 = require("../subagent-control.js");
const subagent_list_js_1 = require("../subagent-list.js");
const common_js_1 = require("./common.js");
const SUBAGENT_ACTIONS = ["list", "kill", "steer"];
const SubagentsToolSchema = typebox_1.Type.Object({
    action: (0, typebox_js_1.optionalStringEnum)(SUBAGENT_ACTIONS),
    target: typebox_1.Type.Optional(typebox_1.Type.String()),
    message: typebox_1.Type.Optional(typebox_1.Type.String()),
    recentMinutes: typebox_1.Type.Optional(typebox_1.Type.Number({ minimum: 1 })),
});
function createSubagentsTool(opts) {
    return {
        label: "Subagents",
        name: "subagents",
        description: "List, kill, or steer spawned sub-agents for this requester session. Use this for sub-agent orchestration.",
        parameters: SubagentsToolSchema,
        execute: async (_toolCallId, args) => {
            const params = args;
            const action = ((0, common_js_1.readStringParam)(params, "action") ?? "list");
            const cfg = (0, config_js_1.loadConfig)();
            const controller = (0, subagent_control_js_1.resolveSubagentController)({
                cfg,
                agentSessionKey: opts?.agentSessionKey,
            });
            const runs = (0, subagent_control_js_1.listControlledSubagentRuns)(controller.controllerSessionKey);
            const recentMinutesRaw = (0, common_js_1.readNumberParam)(params, "recentMinutes");
            const recentMinutes = recentMinutesRaw
                ? Math.max(1, Math.min(subagent_control_js_1.MAX_RECENT_MINUTES, Math.floor(recentMinutesRaw)))
                : subagent_control_js_1.DEFAULT_RECENT_MINUTES;
            const pendingDescendantCount = (0, subagent_list_js_1.createPendingDescendantCounter)();
            const isActive = (entry) => (0, subagent_list_js_1.isActiveSubagentRun)(entry, pendingDescendantCount);
            if (action === "list") {
                const list = (0, subagent_list_js_1.buildSubagentList)({
                    cfg,
                    runs,
                    recentMinutes,
                });
                return (0, common_js_1.jsonResult)({
                    status: "ok",
                    action: "list",
                    requesterSessionKey: controller.controllerSessionKey,
                    callerSessionKey: controller.callerSessionKey,
                    callerIsSubagent: controller.callerIsSubagent,
                    total: list.total,
                    active: list.active.map(({ line: _line, ...view }) => view),
                    recent: list.recent.map(({ line: _line, ...view }) => view),
                    text: list.text,
                });
            }
            if (action === "kill") {
                const target = (0, common_js_1.readStringParam)(params, "target", { required: true });
                if (target === "all" || target === "*") {
                    const result = await (0, subagent_control_js_1.killAllControlledSubagentRuns)({
                        cfg,
                        controller,
                        runs,
                    });
                    if (result.status === "forbidden") {
                        return (0, common_js_1.jsonResult)({
                            status: "forbidden",
                            action: "kill",
                            target: "all",
                            error: result.error,
                        });
                    }
                    return (0, common_js_1.jsonResult)({
                        status: "ok",
                        action: "kill",
                        target: "all",
                        killed: result.killed,
                        labels: result.labels,
                        text: result.killed > 0
                            ? `killed ${result.killed} subagent${result.killed === 1 ? "" : "s"}.`
                            : "no running subagents to kill.",
                    });
                }
                const resolved = (0, subagent_control_js_1.resolveControlledSubagentTarget)(runs, target, {
                    recentMinutes,
                    isActive,
                });
                if (!resolved.entry) {
                    return (0, common_js_1.jsonResult)({
                        status: "error",
                        action: "kill",
                        target,
                        error: resolved.error ?? "Unknown subagent target.",
                    });
                }
                const result = await (0, subagent_control_js_1.killControlledSubagentRun)({
                    cfg,
                    controller,
                    entry: resolved.entry,
                });
                return (0, common_js_1.jsonResult)({
                    status: result.status,
                    action: "kill",
                    target,
                    runId: result.runId,
                    sessionKey: result.sessionKey,
                    label: result.label,
                    cascadeKilled: "cascadeKilled" in result ? result.cascadeKilled : undefined,
                    cascadeLabels: "cascadeLabels" in result ? result.cascadeLabels : undefined,
                    error: "error" in result ? result.error : undefined,
                    text: result.text,
                });
            }
            if (action === "steer") {
                const target = (0, common_js_1.readStringParam)(params, "target", { required: true });
                const message = (0, common_js_1.readStringParam)(params, "message", { required: true });
                if (message.length > subagent_control_js_1.MAX_STEER_MESSAGE_CHARS) {
                    return (0, common_js_1.jsonResult)({
                        status: "error",
                        action: "steer",
                        target,
                        error: `Message too long (${message.length} chars, max ${subagent_control_js_1.MAX_STEER_MESSAGE_CHARS}).`,
                    });
                }
                const resolved = (0, subagent_control_js_1.resolveControlledSubagentTarget)(runs, target, {
                    recentMinutes,
                    isActive,
                });
                if (!resolved.entry) {
                    return (0, common_js_1.jsonResult)({
                        status: "error",
                        action: "steer",
                        target,
                        error: resolved.error ?? "Unknown subagent target.",
                    });
                }
                const result = await (0, subagent_control_js_1.steerControlledSubagentRun)({
                    cfg,
                    controller,
                    entry: resolved.entry,
                    message,
                });
                return (0, common_js_1.jsonResult)({
                    status: result.status,
                    action: "steer",
                    target,
                    runId: result.runId,
                    sessionKey: result.sessionKey,
                    sessionId: result.sessionId,
                    mode: "mode" in result ? result.mode : undefined,
                    label: "label" in result ? result.label : undefined,
                    error: "error" in result ? result.error : undefined,
                    text: result.text,
                });
            }
            return (0, common_js_1.jsonResult)({
                status: "error",
                error: "Unsupported action.",
            });
        },
    };
}
