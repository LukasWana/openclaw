"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.configureCommand = configureCommand;
exports.configureCommandWithSections = configureCommandWithSections;
exports.configureCommandFromSectionsArg = configureCommandFromSectionsArg;
const runtime_js_1 = require("../runtime.js");
const configure_shared_js_1 = require("./configure.shared.js");
const configure_wizard_js_1 = require("./configure.wizard.js");
async function configureCommand(runtime = runtime_js_1.defaultRuntime) {
    await (0, configure_wizard_js_1.runConfigureWizard)({ command: "configure" }, runtime);
}
async function configureCommandWithSections(sections, runtime = runtime_js_1.defaultRuntime) {
    await (0, configure_wizard_js_1.runConfigureWizard)({ command: "configure", sections }, runtime);
}
async function configureCommandFromSectionsArg(rawSections, runtime = runtime_js_1.defaultRuntime) {
    const { sections, invalid } = (0, configure_shared_js_1.parseConfigureWizardSections)(rawSections);
    if (sections.length === 0) {
        await configureCommand(runtime);
        return;
    }
    if (invalid.length > 0) {
        runtime.error(`Invalid --section: ${invalid.join(", ")}. Expected one of: ${configure_shared_js_1.CONFIGURE_WIZARD_SECTIONS.join(", ")}.`);
        runtime.exit(1);
        return;
    }
    await configureCommandWithSections(sections, runtime);
}
