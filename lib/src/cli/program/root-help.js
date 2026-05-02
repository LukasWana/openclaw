"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.renderRootHelpText = renderRootHelpText;
exports.outputRootHelp = outputRootHelp;
const commander_1 = require("commander");
const cli_js_1 = require("../../plugins/cli.js");
const version_js_1 = require("../../version.js");
const command_descriptor_utils_js_1 = require("./command-descriptor-utils.js");
const core_command_descriptors_js_1 = require("./core-command-descriptors.js");
const help_js_1 = require("./help.js");
const subcli_descriptors_js_1 = require("./subcli-descriptors.js");
async function buildRootHelpProgram(renderOptions) {
    const program = new commander_1.Command();
    (0, help_js_1.configureProgramHelp)(program, {
        programVersion: version_js_1.VERSION,
        channelOptions: [],
        messageChannelOptions: "",
        agentChannelOptions: "",
    });
    (0, command_descriptor_utils_js_1.addCommandDescriptorsToProgram)(program, (0, command_descriptor_utils_js_1.collectUniqueCommandDescriptors)([
        (0, core_command_descriptors_js_1.getCoreCliCommandDescriptors)(),
        (0, subcli_descriptors_js_1.getSubCliEntries)(),
        await (0, cli_js_1.getPluginCliCommandDescriptors)(renderOptions?.config, renderOptions?.env, {
            pluginSdkResolution: renderOptions?.pluginSdkResolution,
        }),
    ]));
    return program;
}
async function renderRootHelpText(renderOptions) {
    const program = await buildRootHelpProgram(renderOptions);
    let output = "";
    const originalWrite = process.stdout.write.bind(process.stdout);
    const captureWrite = ((chunk) => {
        output += String(chunk);
        return true;
    });
    process.stdout.write = captureWrite;
    try {
        program.outputHelp();
    }
    finally {
        process.stdout.write = originalWrite;
    }
    return output;
}
async function outputRootHelp(renderOptions) {
    process.stdout.write(await renderRootHelpText(renderOptions));
}
