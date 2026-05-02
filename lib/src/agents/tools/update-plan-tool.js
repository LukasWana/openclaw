"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createUpdatePlanTool = createUpdatePlanTool;
const typebox_1 = require("@sinclair/typebox");
const typebox_js_1 = require("../schema/typebox.js");
const tool_description_presets_js_1 = require("../tool-description-presets.js");
const common_js_1 = require("./common.js");
const PLAN_STEP_STATUSES = ["pending", "in_progress", "completed"];
const UpdatePlanToolSchema = typebox_1.Type.Object({
    explanation: typebox_1.Type.Optional(typebox_1.Type.String({
        description: "Optional short note explaining what changed in the plan.",
    })),
    plan: typebox_1.Type.Array(typebox_1.Type.Object({
        step: typebox_1.Type.String({ description: "Short plan step." }),
        status: (0, typebox_js_1.stringEnum)(PLAN_STEP_STATUSES, {
            description: 'One of "pending", "in_progress", or "completed".',
        }),
    }, { additionalProperties: true }), {
        minItems: 1,
        description: "Ordered list of plan steps. At most one step may be in_progress.",
    }),
});
function readPlanSteps(params) {
    const rawPlan = params.plan;
    if (!Array.isArray(rawPlan) || rawPlan.length === 0) {
        throw new common_js_1.ToolInputError("plan required");
    }
    const steps = rawPlan.map((entry, index) => {
        if (!entry || typeof entry !== "object") {
            throw new common_js_1.ToolInputError(`plan[${index}] must be an object`);
        }
        const stepParams = entry;
        const step = (0, common_js_1.readStringParam)(stepParams, "step", {
            required: true,
            label: `plan[${index}].step`,
        });
        const status = (0, common_js_1.readStringParam)(stepParams, "status", {
            required: true,
            label: `plan[${index}].status`,
        });
        if (!PLAN_STEP_STATUSES.includes(status)) {
            throw new common_js_1.ToolInputError(`plan[${index}].status must be one of ${PLAN_STEP_STATUSES.join(", ")}`);
        }
        return {
            step,
            status: status,
        };
    });
    const inProgressCount = steps.filter((entry) => entry.status === "in_progress").length;
    if (inProgressCount > 1) {
        throw new common_js_1.ToolInputError("plan can contain at most one in_progress step");
    }
    return steps;
}
function createUpdatePlanTool() {
    return {
        label: "Update Plan",
        name: "update_plan",
        displaySummary: tool_description_presets_js_1.UPDATE_PLAN_TOOL_DISPLAY_SUMMARY,
        description: (0, tool_description_presets_js_1.describeUpdatePlanTool)(),
        parameters: UpdatePlanToolSchema,
        execute: async (_toolCallId, args) => {
            const params = args;
            const explanation = (0, common_js_1.readStringParam)(params, "explanation");
            const plan = readPlanSteps(params);
            return {
                content: [],
                details: {
                    status: "updated",
                    ...(explanation ? { explanation } : {}),
                    plan,
                },
            };
        },
    };
}
