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
exports.getCoreCliCommandsWithSubcommands = exports.getCoreCliCommandDescriptors = void 0;
exports.getCoreCliCommandNames = getCoreCliCommandNames;
exports.registerCoreCliByName = registerCoreCliByName;
exports.registerCoreCliCommands = registerCoreCliCommands;
const argv_invocation_js_1 = require("../argv-invocation.js");
const command_registration_policy_js_1 = require("../command-registration-policy.js");
const command_group_descriptors_js_1 = require("./command-group-descriptors.js");
const core_command_descriptors_js_1 = require("./core-command-descriptors.js");
Object.defineProperty(exports, "getCoreCliCommandDescriptors", { enumerable: true, get: function () { return core_command_descriptors_js_1.getCoreCliCommandDescriptors; } });
Object.defineProperty(exports, "getCoreCliCommandsWithSubcommands", { enumerable: true, get: function () { return core_command_descriptors_js_1.getCoreCliCommandsWithSubcommands; } });
const register_command_groups_js_1 = require("./register-command-groups.js");
function withProgramOnlySpecs(specs) {
    return specs.map((spec) => ({
        commandNames: spec.commandNames,
        register: async ({ program }) => {
            await spec.register(program);
        },
    }));
}
// Note for humans and agents:
// If you update the list of commands, also check whether they have subcommands
// and set the flag accordingly.
const coreEntrySpecs = [
    ...withProgramOnlySpecs((0, command_group_descriptors_js_1.defineImportedProgramCommandGroupSpecs)([
        {
            commandNames: ["setup"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("./register.setup.js"))),
            exportName: "registerSetupCommand",
        },
        {
            commandNames: ["onboard"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("./register.onboard.js"))),
            exportName: "registerOnboardCommand",
        },
        {
            commandNames: ["configure"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("./register.configure.js"))),
            exportName: "registerConfigureCommand",
        },
        {
            commandNames: ["config"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../config-cli.js"))),
            exportName: "registerConfigCli",
        },
        {
            commandNames: ["backup"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("./register.backup.js"))),
            exportName: "registerBackupCommand",
        },
        {
            commandNames: ["doctor", "dashboard", "reset", "uninstall"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("./register.maintenance.js"))),
            exportName: "registerMaintenanceCommands",
        },
    ])),
    (0, command_group_descriptors_js_1.defineImportedCommandGroupSpec)(["message"], () => Promise.resolve().then(() => __importStar(require("./register.message.js"))), (mod, { program, ctx }) => {
        mod.registerMessageCommands(program, ctx);
    }),
    ...withProgramOnlySpecs((0, command_group_descriptors_js_1.defineImportedProgramCommandGroupSpecs)([
        {
            commandNames: ["mcp"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../mcp-cli.js"))),
            exportName: "registerMcpCli",
        },
    ])),
    (0, command_group_descriptors_js_1.defineImportedCommandGroupSpec)(["agent", "agents"], () => Promise.resolve().then(() => __importStar(require("./register.agent.js"))), (mod, { program, ctx }) => {
        mod.registerAgentCommands(program, {
            agentChannelOptions: ctx.agentChannelOptions,
        });
    }),
    ...withProgramOnlySpecs((0, command_group_descriptors_js_1.defineImportedProgramCommandGroupSpecs)([
        {
            commandNames: ["status", "health", "sessions", "tasks"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("./register.status-health-sessions.js"))),
            exportName: "registerStatusHealthSessionsCommands",
        },
    ])),
];
function resolveCoreCommandGroups(ctx, argv) {
    return (0, command_group_descriptors_js_1.buildCommandGroupEntries)((0, core_command_descriptors_js_1.getCoreCliCommandDescriptors)(), coreEntrySpecs, (register) => async (program) => {
        await register({ program, ctx, argv });
    });
}
function getCoreCliCommandNames() {
    return (0, core_command_descriptors_js_1.getCoreCliCommandNames)();
}
async function registerCoreCliByName(program, ctx, name, argv = process.argv) {
    return (0, register_command_groups_js_1.registerCommandGroupByName)(program, resolveCoreCommandGroups(ctx, argv), name);
}
function registerCoreCliCommands(program, ctx, argv) {
    const { primary } = (0, argv_invocation_js_1.resolveCliArgvInvocation)(argv);
    (0, register_command_groups_js_1.registerCommandGroups)(program, resolveCoreCommandGroups(ctx, argv), {
        eager: false,
        primary,
        registerPrimaryOnly: Boolean(primary && (0, command_registration_policy_js_1.shouldRegisterPrimaryCommandOnly)(argv)),
    });
}
