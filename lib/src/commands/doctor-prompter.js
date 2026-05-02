"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createDoctorPrompter = createDoctorPrompter;
const prompts_1 = require("@clack/prompts");
const prompt_style_js_1 = require("../terminal/prompt-style.js");
const doctor_repair_mode_js_1 = require("./doctor-repair-mode.js");
const onboard_helpers_js_1 = require("./onboard-helpers.js");
function createDoctorPrompter(params) {
    const repairMode = (0, doctor_repair_mode_js_1.resolveDoctorRepairMode)(params.options);
    const confirmDefault = async (p) => {
        if ((0, doctor_repair_mode_js_1.shouldAutoApproveDoctorFix)(repairMode)) {
            return true;
        }
        if (repairMode.nonInteractive) {
            return false;
        }
        if (!repairMode.canPrompt) {
            return p.initialValue ?? false;
        }
        return (0, onboard_helpers_js_1.guardCancel)(await (0, prompts_1.confirm)({
            ...p,
            message: (0, prompt_style_js_1.stylePromptMessage)(p.message),
        }), params.runtime);
    };
    return {
        confirm: confirmDefault,
        confirmAutoFix: confirmDefault,
        confirmAggressiveAutoFix: async (p) => {
            if ((0, doctor_repair_mode_js_1.shouldAutoApproveDoctorFix)(repairMode, { requiresForce: true })) {
                return true;
            }
            if (repairMode.nonInteractive) {
                return false;
            }
            if (repairMode.shouldRepair && !repairMode.shouldForce) {
                return false;
            }
            if (!repairMode.canPrompt) {
                return p.initialValue ?? false;
            }
            return (0, onboard_helpers_js_1.guardCancel)(await (0, prompts_1.confirm)({
                ...p,
                message: (0, prompt_style_js_1.stylePromptMessage)(p.message),
            }), params.runtime);
        },
        confirmRuntimeRepair: async (p) => {
            if ((0, doctor_repair_mode_js_1.shouldAutoApproveDoctorFix)(repairMode, { blockDuringUpdate: true })) {
                return true;
            }
            if (repairMode.nonInteractive) {
                return false;
            }
            if (!repairMode.canPrompt) {
                return p.initialValue ?? false;
            }
            return (0, onboard_helpers_js_1.guardCancel)(await (0, prompts_1.confirm)({
                ...p,
                message: (0, prompt_style_js_1.stylePromptMessage)(p.message),
            }), params.runtime);
        },
        select: async (p, fallback) => {
            if (!repairMode.canPrompt || repairMode.shouldRepair) {
                return fallback;
            }
            return (0, onboard_helpers_js_1.guardCancel)(await (0, prompts_1.select)({
                ...p,
                message: (0, prompt_style_js_1.stylePromptMessage)(p.message),
                options: p.options.map((opt) => opt.hint === undefined ? opt : { ...opt, hint: (0, prompt_style_js_1.stylePromptHint)(opt.hint) }),
            }), params.runtime);
        },
        shouldRepair: repairMode.shouldRepair,
        shouldForce: repairMode.shouldForce,
        repairMode,
    };
}
