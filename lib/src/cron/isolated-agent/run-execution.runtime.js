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
exports.logWarn = exports.registerAgentRunContext = exports.resolveSessionTranscriptPath = exports.normalizeVerboseLevel = exports.isCliProvider = exports.runWithModelFallback = exports.LiveSessionModelSwitchError = exports.resolveBootstrapWarningSignaturesSeen = exports.resolveEffectiveModelFallbacks = void 0;
exports.getCliSessionId = getCliSessionId;
exports.runCliAgent = runCliAgent;
var agent_scope_js_1 = require("../../agents/agent-scope.js");
Object.defineProperty(exports, "resolveEffectiveModelFallbacks", { enumerable: true, get: function () { return agent_scope_js_1.resolveEffectiveModelFallbacks; } });
var bootstrap_budget_js_1 = require("../../agents/bootstrap-budget.js");
Object.defineProperty(exports, "resolveBootstrapWarningSignaturesSeen", { enumerable: true, get: function () { return bootstrap_budget_js_1.resolveBootstrapWarningSignaturesSeen; } });
var live_model_switch_error_js_1 = require("../../agents/live-model-switch-error.js");
Object.defineProperty(exports, "LiveSessionModelSwitchError", { enumerable: true, get: function () { return live_model_switch_error_js_1.LiveSessionModelSwitchError; } });
var model_fallback_js_1 = require("../../agents/model-fallback.js");
Object.defineProperty(exports, "runWithModelFallback", { enumerable: true, get: function () { return model_fallback_js_1.runWithModelFallback; } });
var model_selection_cli_js_1 = require("../../agents/model-selection-cli.js");
Object.defineProperty(exports, "isCliProvider", { enumerable: true, get: function () { return model_selection_cli_js_1.isCliProvider; } });
var thinking_shared_js_1 = require("../../auto-reply/thinking.shared.js");
Object.defineProperty(exports, "normalizeVerboseLevel", { enumerable: true, get: function () { return thinking_shared_js_1.normalizeVerboseLevel; } });
var paths_js_1 = require("../../config/sessions/paths.js");
Object.defineProperty(exports, "resolveSessionTranscriptPath", { enumerable: true, get: function () { return paths_js_1.resolveSessionTranscriptPath; } });
var agent_events_js_1 = require("../../infra/agent-events.js");
Object.defineProperty(exports, "registerAgentRunContext", { enumerable: true, get: function () { return agent_events_js_1.registerAgentRunContext; } });
var logger_js_1 = require("../../logger.js");
Object.defineProperty(exports, "logWarn", { enumerable: true, get: function () { return logger_js_1.logWarn; } });
let cronExecutionCliRuntimePromise;
async function loadCronExecutionCliRuntime() {
    cronExecutionCliRuntimePromise ?? (cronExecutionCliRuntimePromise = Promise.resolve().then(() => __importStar(require("./run-execution-cli.runtime.js"))));
    return await cronExecutionCliRuntimePromise;
}
async function getCliSessionId(...args) {
    const runtime = await loadCronExecutionCliRuntime();
    return runtime.getCliSessionId(...args);
}
async function runCliAgent(...args) {
    const runtime = await loadCronExecutionCliRuntime();
    return runtime.runCliAgent(...args);
}
