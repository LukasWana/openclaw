"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSubCliCommandsWithSubcommands = void 0;
exports.getSubCliEntries = getSubCliEntries;
exports.registerSubCliByName = registerSubCliByName;
exports.registerSubCliCommands = registerSubCliCommands;
const argv_invocation_js_1 = require("../argv-invocation.js");
const command_registration_policy_js_1 = require("../command-registration-policy.js");
const command_group_descriptors_js_1 = require("./command-group-descriptors.js");
const private_qa_cli_js_1 = require("./private-qa-cli.js");
const register_command_groups_js_1 = require("./register-command-groups.js");
const subcli_descriptors_js_1 = require("./subcli-descriptors.js");
Object.defineProperty(exports, "getSubCliCommandsWithSubcommands", { enumerable: true, get: function () { return subcli_descriptors_js_1.getSubCliCommandsWithSubcommands; } });
async function registerSubCliWithPluginCommands(program, registerSubCli, pluginCliPosition) {
    const { registerPluginCliCommandsFromValidatedConfig } = await Promise.resolve().then(() => __importStar(require("../../plugins/cli.js")));
    if (pluginCliPosition === "before") {
        await registerPluginCliCommandsFromValidatedConfig(program);
    }
    await registerSubCli();
    if (pluginCliPosition === "after") {
        await registerPluginCliCommandsFromValidatedConfig(program);
    }
}
// Note for humans and agents:
// If you update the list of commands, also check whether they have subcommands
// and set the flag accordingly.
const entrySpecs = [
    ...(0, command_group_descriptors_js_1.defineImportedProgramCommandGroupSpecs)([
        {
            commandNames: ["acp"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../acp-cli.js"))),
            exportName: "registerAcpCli",
        },
        {
            commandNames: ["gateway"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../gateway-cli.js"))),
            exportName: "registerGatewayCli",
        },
        {
            commandNames: ["daemon"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../daemon-cli.js"))),
            exportName: "registerDaemonCli",
        },
        {
            commandNames: ["logs"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../logs-cli.js"))),
            exportName: "registerLogsCli",
        },
        {
            commandNames: ["system"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../system-cli.js"))),
            exportName: "registerSystemCli",
        },
        {
            commandNames: ["models"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../models-cli.js"))),
            exportName: "registerModelsCli",
        },
        {
            commandNames: ["infer", "capability"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../capability-cli.js"))),
            exportName: "registerCapabilityCli",
        },
        {
            commandNames: ["approvals"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../exec-approvals-cli.js"))),
            exportName: "registerExecApprovalsCli",
        },
        {
            commandNames: ["exec-policy"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../exec-policy-cli.js"))),
            exportName: "registerExecPolicyCli",
        },
        {
            commandNames: ["nodes"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../nodes-cli.js"))),
            exportName: "registerNodesCli",
        },
        {
            commandNames: ["devices"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../devices-cli.js"))),
            exportName: "registerDevicesCli",
        },
        {
            commandNames: ["node"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../node-cli.js"))),
            exportName: "registerNodeCli",
        },
        {
            commandNames: ["sandbox"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../sandbox-cli.js"))),
            exportName: "registerSandboxCli",
        },
        {
            commandNames: ["tui"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../tui-cli.js"))),
            exportName: "registerTuiCli",
        },
        {
            commandNames: ["cron"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../cron-cli.js"))),
            exportName: "registerCronCli",
        },
        {
            commandNames: ["dns"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../dns-cli.js"))),
            exportName: "registerDnsCli",
        },
        {
            commandNames: ["docs"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../docs-cli.js"))),
            exportName: "registerDocsCli",
        },
        {
            commandNames: ["qa"],
            loadModule: private_qa_cli_js_1.loadPrivateQaCliModule,
            exportName: "registerQaLabCli",
        },
        {
            commandNames: ["proxy"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../proxy-cli.js"))),
            exportName: "registerProxyCli",
        },
        {
            commandNames: ["hooks"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../hooks-cli.js"))),
            exportName: "registerHooksCli",
        },
        {
            commandNames: ["webhooks"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../webhooks-cli.js"))),
            exportName: "registerWebhooksCli",
        },
        {
            commandNames: ["qr"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../qr-cli.js"))),
            exportName: "registerQrCli",
        },
        {
            commandNames: ["clawbot"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../clawbot-cli.js"))),
            exportName: "registerClawbotCli",
        },
    ]),
    {
        commandNames: ["pairing"],
        register: async (program) => {
            await registerSubCliWithPluginCommands(program, async () => {
                const mod = await Promise.resolve().then(() => __importStar(require("../pairing-cli.js")));
                mod.registerPairingCli(program);
            }, "before");
        },
    },
    {
        commandNames: ["plugins"],
        register: async (program) => {
            await registerSubCliWithPluginCommands(program, async () => {
                const mod = await Promise.resolve().then(() => __importStar(require("../plugins-cli.js")));
                mod.registerPluginsCli(program);
            }, "after");
        },
    },
    ...(0, command_group_descriptors_js_1.defineImportedProgramCommandGroupSpecs)([
        {
            commandNames: ["channels"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../channels-cli.js"))),
            exportName: "registerChannelsCli",
        },
        {
            commandNames: ["directory"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../directory-cli.js"))),
            exportName: "registerDirectoryCli",
        },
        {
            commandNames: ["security"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../security-cli.js"))),
            exportName: "registerSecurityCli",
        },
        {
            commandNames: ["secrets"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../secrets-cli.js"))),
            exportName: "registerSecretsCli",
        },
        {
            commandNames: ["skills"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../skills-cli.js"))),
            exportName: "registerSkillsCli",
        },
        {
            commandNames: ["update"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../update-cli.js"))),
            exportName: "registerUpdateCli",
        },
    ]),
];
function resolveSubCliCommandGroups() {
    const descriptors = (0, subcli_descriptors_js_1.getSubCliEntries)();
    const descriptorNames = new Set(descriptors.map((descriptor) => descriptor.name));
    return (0, command_group_descriptors_js_1.buildCommandGroupEntries)(descriptors, entrySpecs.filter((spec) => spec.commandNames.every((name) => descriptorNames.has(name))), (register) => register);
}
function getSubCliEntries() {
    return (0, subcli_descriptors_js_1.getSubCliEntries)();
}
async function registerSubCliByName(program, name) {
    return (0, register_command_groups_js_1.registerCommandGroupByName)(program, resolveSubCliCommandGroups(), name);
}
function registerSubCliCommands(program, argv = process.argv) {
    const { primary } = (0, argv_invocation_js_1.resolveCliArgvInvocation)(argv);
    (0, register_command_groups_js_1.registerCommandGroups)(program, resolveSubCliCommandGroups(), {
        eager: (0, command_registration_policy_js_1.shouldEagerRegisterSubcommands)(),
        primary,
        registerPrimaryOnly: Boolean(primary && (0, command_registration_policy_js_1.shouldRegisterPrimarySubcommandOnly)(argv)),
    });
}
