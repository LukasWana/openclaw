"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEGACY_CLAUDE_CLI_LOG_OUTPUT_ENV = exports.CLI_BACKEND_LOG_OUTPUT_ENV = exports.cliBackendLog = void 0;
const subsystem_js_1 = require("../../logging/subsystem.js");
exports.cliBackendLog = (0, subsystem_js_1.createSubsystemLogger)("agent/cli-backend");
exports.CLI_BACKEND_LOG_OUTPUT_ENV = "OPENCLAW_CLI_BACKEND_LOG_OUTPUT";
exports.LEGACY_CLAUDE_CLI_LOG_OUTPUT_ENV = "OPENCLAW_CLAUDE_CLI_LOG_OUTPUT";
