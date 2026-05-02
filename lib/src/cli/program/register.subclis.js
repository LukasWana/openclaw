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
const register_command_groups_js_1 = require("./register-command-groups.js");
const register_subclis_core_js_1 = require("./register.subclis-core.js");
const subcli_descriptors_js_1 = require("./subcli-descriptors.js");
Object.defineProperty(exports, "getSubCliCommandsWithSubcommands", { enumerable: true, get: function () { return subcli_descriptors_js_1.getSubCliCommandsWithSubcommands; } });
const entrySpecs = [
    ...(0, command_group_descriptors_js_1.defineImportedProgramCommandGroupSpecs)([
        {
            commandNames: ["completion"],
            loadModule: () => Promise.resolve().then(() => __importStar(require("../completion-cli.js"))),
            exportName: "registerCompletionCli",
        },
    ]),
];
function resolveSubCliCommandGroups() {
    return (0, command_group_descriptors_js_1.buildCommandGroupEntries)((0, subcli_descriptors_js_1.getSubCliEntries)(), entrySpecs, (register) => register);
}
function getSubCliEntries() {
    return (0, subcli_descriptors_js_1.getSubCliEntries)();
}
async function registerSubCliByName(program, name) {
    if (await (0, register_subclis_core_js_1.registerSubCliByName)(program, name)) {
        return true;
    }
    return (0, register_command_groups_js_1.registerCommandGroupByName)(program, resolveSubCliCommandGroups(), name);
}
function registerSubCliCommands(program, argv = process.argv) {
    (0, register_subclis_core_js_1.registerSubCliCommands)(program, argv);
    const { primary } = (0, argv_invocation_js_1.resolveCliArgvInvocation)(argv);
    (0, register_command_groups_js_1.registerCommandGroups)(program, resolveSubCliCommandGroups(), {
        eager: (0, command_registration_policy_js_1.shouldEagerRegisterSubcommands)(),
        primary,
        registerPrimaryOnly: Boolean(primary && (0, command_registration_policy_js_1.shouldRegisterPrimarySubcommandOnly)(argv)),
    });
}
