"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldRegisterPrimaryCommandOnly = shouldRegisterPrimaryCommandOnly;
exports.shouldSkipPluginCommandRegistration = shouldSkipPluginCommandRegistration;
exports.shouldEagerRegisterSubcommands = shouldEagerRegisterSubcommands;
exports.shouldRegisterPrimarySubcommandOnly = shouldRegisterPrimarySubcommandOnly;
const env_js_1 = require("../infra/env.js");
const argv_invocation_js_1 = require("./argv-invocation.js");
function shouldRegisterPrimaryCommandOnly(argv) {
    const invocation = (0, argv_invocation_js_1.resolveCliArgvInvocation)(argv);
    return invocation.primary !== null || !invocation.hasHelpOrVersion;
}
function shouldSkipPluginCommandRegistration(params) {
    if (params.hasBuiltinPrimary) {
        return true;
    }
    if (!params.primary) {
        return (0, argv_invocation_js_1.resolveCliArgvInvocation)(params.argv).hasHelpOrVersion;
    }
    return false;
}
function shouldEagerRegisterSubcommands(env = process.env) {
    return (0, env_js_1.isTruthyEnvValue)(env.OPENCLAW_DISABLE_LAZY_SUBCOMMANDS);
}
function shouldRegisterPrimarySubcommandOnly(argv, env = process.env) {
    return !shouldEagerRegisterSubcommands(env) && shouldRegisterPrimaryCommandOnly(argv);
}
