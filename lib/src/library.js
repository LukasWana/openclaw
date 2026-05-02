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
exports.waitForever = exports.saveSessionStore = exports.resolveStorePath = exports.resolveSessionKey = exports.PortInUseError = exports.normalizeE164 = exports.loadSessionStore = exports.loadConfig = exports.handlePortError = exports.ensurePortAvailable = exports.describePortOwner = exports.deriveSessionKey = exports.createDefaultDeps = exports.applyTemplate = exports.monitorWebChannel = exports.runCommandWithTimeout = exports.runExec = exports.ensureBinary = exports.promptYesNo = exports.getReplyFromConfig = void 0;
const templating_js_1 = require("./auto-reply/templating.js");
Object.defineProperty(exports, "applyTemplate", { enumerable: true, get: function () { return templating_js_1.applyTemplate; } });
const deps_js_1 = require("./cli/deps.js");
Object.defineProperty(exports, "createDefaultDeps", { enumerable: true, get: function () { return deps_js_1.createDefaultDeps; } });
const wait_js_1 = require("./cli/wait.js");
Object.defineProperty(exports, "waitForever", { enumerable: true, get: function () { return wait_js_1.waitForever; } });
const config_js_1 = require("./config/config.js");
Object.defineProperty(exports, "loadConfig", { enumerable: true, get: function () { return config_js_1.loadConfig; } });
const paths_js_1 = require("./config/sessions/paths.js");
Object.defineProperty(exports, "resolveStorePath", { enumerable: true, get: function () { return paths_js_1.resolveStorePath; } });
const session_key_js_1 = require("./config/sessions/session-key.js");
Object.defineProperty(exports, "deriveSessionKey", { enumerable: true, get: function () { return session_key_js_1.deriveSessionKey; } });
Object.defineProperty(exports, "resolveSessionKey", { enumerable: true, get: function () { return session_key_js_1.resolveSessionKey; } });
const store_js_1 = require("./config/sessions/store.js");
Object.defineProperty(exports, "loadSessionStore", { enumerable: true, get: function () { return store_js_1.loadSessionStore; } });
Object.defineProperty(exports, "saveSessionStore", { enumerable: true, get: function () { return store_js_1.saveSessionStore; } });
const ports_js_1 = require("./infra/ports.js");
Object.defineProperty(exports, "describePortOwner", { enumerable: true, get: function () { return ports_js_1.describePortOwner; } });
Object.defineProperty(exports, "ensurePortAvailable", { enumerable: true, get: function () { return ports_js_1.ensurePortAvailable; } });
Object.defineProperty(exports, "handlePortError", { enumerable: true, get: function () { return ports_js_1.handlePortError; } });
Object.defineProperty(exports, "PortInUseError", { enumerable: true, get: function () { return ports_js_1.PortInUseError; } });
const utils_js_1 = require("./utils.js");
Object.defineProperty(exports, "normalizeE164", { enumerable: true, get: function () { return utils_js_1.normalizeE164; } });
let replyRuntimePromise = null;
let promptRuntimePromise = null;
let binariesRuntimePromise = null;
let execRuntimePromise = null;
let webChannelRuntimePromise = null;
function loadReplyRuntime() {
    replyRuntimePromise ?? (replyRuntimePromise = Promise.resolve().then(() => __importStar(require("./auto-reply/reply.runtime.js"))));
    return replyRuntimePromise;
}
function loadPromptRuntime() {
    promptRuntimePromise ?? (promptRuntimePromise = Promise.resolve().then(() => __importStar(require("./cli/prompt.js"))));
    return promptRuntimePromise;
}
function loadBinariesRuntime() {
    binariesRuntimePromise ?? (binariesRuntimePromise = Promise.resolve().then(() => __importStar(require("./infra/binaries.js"))));
    return binariesRuntimePromise;
}
function loadExecRuntime() {
    execRuntimePromise ?? (execRuntimePromise = Promise.resolve().then(() => __importStar(require("./process/exec.js"))));
    return execRuntimePromise;
}
function loadWebChannelRuntime() {
    webChannelRuntimePromise ?? (webChannelRuntimePromise = Promise.resolve().then(() => __importStar(require("./plugins/runtime/runtime-web-channel-plugin.js"))));
    return webChannelRuntimePromise;
}
const getReplyFromConfig = async (...args) => (await loadReplyRuntime()).getReplyFromConfig(...args);
exports.getReplyFromConfig = getReplyFromConfig;
const promptYesNo = async (...args) => (await loadPromptRuntime()).promptYesNo(...args);
exports.promptYesNo = promptYesNo;
const ensureBinary = async (...args) => (await loadBinariesRuntime()).ensureBinary(...args);
exports.ensureBinary = ensureBinary;
const runExec = async (...args) => (await loadExecRuntime()).runExec(...args);
exports.runExec = runExec;
const runCommandWithTimeout = async (...args) => (await loadExecRuntime()).runCommandWithTimeout(...args);
exports.runCommandWithTimeout = runCommandWithTimeout;
const monitorWebChannel = async (...args) => (await loadWebChannelRuntime()).monitorWebChannel(...args);
exports.monitorWebChannel = monitorWebChannel;
