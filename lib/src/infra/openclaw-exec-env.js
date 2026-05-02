"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OPENCLAW_CLI_ENV_VALUE = exports.OPENCLAW_CLI_ENV_VAR = void 0;
exports.markOpenClawExecEnv = markOpenClawExecEnv;
exports.ensureOpenClawExecMarkerOnProcess = ensureOpenClawExecMarkerOnProcess;
exports.OPENCLAW_CLI_ENV_VAR = "OPENCLAW_CLI";
exports.OPENCLAW_CLI_ENV_VALUE = "1";
function markOpenClawExecEnv(env) {
    return {
        ...env,
        [exports.OPENCLAW_CLI_ENV_VAR]: exports.OPENCLAW_CLI_ENV_VALUE,
    };
}
function ensureOpenClawExecMarkerOnProcess(env = process.env) {
    env[exports.OPENCLAW_CLI_ENV_VAR] = exports.OPENCLAW_CLI_ENV_VALUE;
    return env;
}
