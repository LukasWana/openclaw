"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerCoreCliCommands = exports.registerCoreCliByName = exports.getCoreCliCommandsWithSubcommands = exports.getCoreCliCommandNames = exports.getCoreCliCommandDescriptors = void 0;
exports.registerProgramCommands = registerProgramCommands;
const command_registry_core_js_1 = require("./command-registry-core.js");
Object.defineProperty(exports, "getCoreCliCommandDescriptors", { enumerable: true, get: function () { return command_registry_core_js_1.getCoreCliCommandDescriptors; } });
Object.defineProperty(exports, "getCoreCliCommandNames", { enumerable: true, get: function () { return command_registry_core_js_1.getCoreCliCommandNames; } });
Object.defineProperty(exports, "getCoreCliCommandsWithSubcommands", { enumerable: true, get: function () { return command_registry_core_js_1.getCoreCliCommandsWithSubcommands; } });
Object.defineProperty(exports, "registerCoreCliByName", { enumerable: true, get: function () { return command_registry_core_js_1.registerCoreCliByName; } });
Object.defineProperty(exports, "registerCoreCliCommands", { enumerable: true, get: function () { return command_registry_core_js_1.registerCoreCliCommands; } });
const register_subclis_js_1 = require("./register.subclis.js");
function registerProgramCommands(program, ctx, argv = process.argv) {
    (0, command_registry_core_js_1.registerCoreCliCommands)(program, ctx, argv);
    (0, register_subclis_js_1.registerSubCliCommands)(program, argv);
}
