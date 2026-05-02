"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.doctorCommand = doctorCommand;
const prompts_1 = require("@clack/prompts");
const doctor_config_flow_js_1 = require("../commands/doctor-config-flow.js");
const doctor_install_js_1 = require("../commands/doctor-install.js");
const doctor_platform_notes_js_1 = require("../commands/doctor-platform-notes.js");
const doctor_prompter_js_1 = require("../commands/doctor-prompter.js");
const doctor_ui_js_1 = require("../commands/doctor-ui.js");
const doctor_update_js_1 = require("../commands/doctor-update.js");
const onboard_helpers_js_1 = require("../commands/onboard-helpers.js");
const config_js_1 = require("../config/config.js");
const openclaw_root_js_1 = require("../infra/openclaw-root.js");
const runtime_js_1 = require("../runtime.js");
const prompt_style_js_1 = require("../terminal/prompt-style.js");
const doctor_health_contributions_js_1 = require("./doctor-health-contributions.js");
const intro = (message) => (0, prompts_1.intro)((0, prompt_style_js_1.stylePromptTitle)(message) ?? message);
const outro = (message) => (0, prompts_1.outro)((0, prompt_style_js_1.stylePromptTitle)(message) ?? message);
async function doctorCommand(runtime = runtime_js_1.defaultRuntime, options = {}) {
    const prompter = (0, doctor_prompter_js_1.createDoctorPrompter)({ runtime, options });
    (0, onboard_helpers_js_1.printWizardHeader)(runtime);
    intro("OpenClaw doctor");
    const root = await (0, openclaw_root_js_1.resolveOpenClawPackageRoot)({
        moduleUrl: import.meta.url,
        argv1: process.argv[1],
        cwd: process.cwd(),
    });
    const updateResult = await (0, doctor_update_js_1.maybeOfferUpdateBeforeDoctor)({
        runtime,
        options,
        root,
        confirm: (p) => prompter.confirm(p),
        outro,
    });
    if (updateResult.handled) {
        return;
    }
    await (0, doctor_ui_js_1.maybeRepairUiProtocolFreshness)(runtime, prompter);
    (0, doctor_install_js_1.noteSourceInstallIssues)(root);
    (0, doctor_platform_notes_js_1.noteStartupOptimizationHints)();
    const configResult = await (0, doctor_config_flow_js_1.loadAndMaybeMigrateDoctorConfig)({
        options,
        confirm: (p) => prompter.confirm(p),
    });
    const ctx = {
        runtime,
        options,
        prompter,
        configResult,
        cfg: configResult.cfg,
        cfgForPersistence: structuredClone(configResult.cfg),
        sourceConfigValid: configResult.sourceConfigValid ?? true,
        configPath: configResult.path ?? config_js_1.CONFIG_PATH,
    };
    await (0, doctor_health_contributions_js_1.runDoctorHealthContributions)(ctx);
    outro("Doctor complete.");
}
