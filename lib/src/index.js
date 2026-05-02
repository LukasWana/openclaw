#!/usr/bin/env node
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.waitForever = exports.saveSessionStore = exports.runExec = exports.runCommandWithTimeout = exports.resolveStorePath = exports.resolveSessionKey = exports.promptYesNo = exports.PortInUseError = exports.normalizeE164 = exports.monitorWebChannel = exports.loadSessionStore = exports.loadConfig = exports.handlePortError = exports.getReplyFromConfig = exports.ensurePortAvailable = exports.ensureBinary = exports.describePortOwner = exports.deriveSessionKey = exports.createDefaultDeps = exports.applyTemplate = void 0;
exports.runLegacyCliEntry = runLegacyCliEntry;
const node_process_1 = __importDefault(require("node:process"));
const node_url_1 = require("node:url");
const errors_js_1 = require("./infra/errors.js");
const is_main_js_1 = require("./infra/is-main.js");
const unhandled_rejections_js_1 = require("./infra/unhandled-rejections.js");
async function loadLegacyCliDeps() {
    const [{ installGaxiosFetchCompat }, { runCli }] = await Promise.all([
        Promise.resolve().then(() => __importStar(require("./infra/gaxios-fetch-compat.js"))),
        Promise.resolve().then(() => __importStar(require("./cli/run-main.js"))),
    ]);
    return { installGaxiosFetchCompat, runCli };
}
// Legacy direct file entrypoint only. Package root exports now live in library.ts.
async function runLegacyCliEntry(argv = node_process_1.default.argv, deps) {
    const { installGaxiosFetchCompat, runCli } = deps ?? (await loadLegacyCliDeps());
    await installGaxiosFetchCompat();
    await runCli(argv);
}
const isMain = (0, is_main_js_1.isMainModule)({
    currentFile: (0, node_url_1.fileURLToPath)(import.meta.url),
});
if (!isMain) {
    ({
        applyTemplate: exports.applyTemplate,
        createDefaultDeps: exports.createDefaultDeps,
        deriveSessionKey: exports.deriveSessionKey,
        describePortOwner: exports.describePortOwner,
        ensureBinary: exports.ensureBinary,
        ensurePortAvailable: exports.ensurePortAvailable,
        getReplyFromConfig: exports.getReplyFromConfig,
        handlePortError: exports.handlePortError,
        loadConfig: exports.loadConfig,
        loadSessionStore: exports.loadSessionStore,
        monitorWebChannel: exports.monitorWebChannel,
        normalizeE164: exports.normalizeE164,
        PortInUseError: exports.PortInUseError,
        promptYesNo: exports.promptYesNo,
        resolveSessionKey: exports.resolveSessionKey,
        resolveStorePath: exports.resolveStorePath,
        runCommandWithTimeout: exports.runCommandWithTimeout,
        runExec: exports.runExec,
        saveSessionStore: exports.saveSessionStore,
        waitForever: exports.waitForever,
    } = await Promise.resolve().then(() => __importStar(require("./library.js"))));
}
if (isMain) {
    const { restoreTerminalState } = await Promise.resolve().then(() => __importStar(require("./terminal/restore.js")));
    // Global error handlers to prevent silent crashes from unhandled rejections/exceptions.
    // These log the error and exit gracefully instead of crashing without trace.
    (0, unhandled_rejections_js_1.installUnhandledRejectionHandler)();
    node_process_1.default.on("uncaughtException", (error) => {
        console.error("[openclaw] Uncaught exception:", (0, errors_js_1.formatUncaughtError)(error));
        restoreTerminalState("uncaught exception", { resumeStdinIfPaused: false });
        node_process_1.default.exit(1);
    });
    void runLegacyCliEntry(node_process_1.default.argv).catch((err) => {
        console.error("[openclaw] CLI failed:", (0, errors_js_1.formatUncaughtError)(err));
        restoreTerminalState("legacy cli failure", { resumeStdinIfPaused: false });
        node_process_1.default.exit(1);
    });
}
