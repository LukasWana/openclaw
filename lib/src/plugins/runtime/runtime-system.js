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
exports.createRuntimeSystem = createRuntimeSystem;
const heartbeat_wake_js_1 = require("../../infra/heartbeat-wake.js");
const system_events_js_1 = require("../../infra/system-events.js");
const exec_js_1 = require("../../process/exec.js");
const lazy_runtime_js_1 = require("../../shared/lazy-runtime.js");
const native_deps_js_1 = require("./native-deps.js");
const loadHeartbeatRunnerRuntime = (0, lazy_runtime_js_1.createLazyRuntimeModule)(() => Promise.resolve().then(() => __importStar(require("../../infra/heartbeat-runner.js"))));
const runHeartbeatOnceInternal = (0, lazy_runtime_js_1.createLazyRuntimeMethod)(loadHeartbeatRunnerRuntime, (runtime) => runtime.runHeartbeatOnce);
function createRuntimeSystem() {
    return {
        enqueueSystemEvent: system_events_js_1.enqueueSystemEvent,
        requestHeartbeatNow: heartbeat_wake_js_1.requestHeartbeatNow,
        runHeartbeatOnce: (opts) => {
            // Destructure to forward only the plugin-safe subset; prevent cfg/deps injection at runtime.
            const { reason, agentId, sessionKey, heartbeat } = opts ?? {};
            return runHeartbeatOnceInternal({
                reason,
                agentId,
                sessionKey,
                heartbeat: heartbeat ? { target: heartbeat.target } : undefined,
            });
        },
        runCommandWithTimeout: exec_js_1.runCommandWithTimeout,
        formatNativeDependencyHint: native_deps_js_1.formatNativeDependencyHint,
    };
}
