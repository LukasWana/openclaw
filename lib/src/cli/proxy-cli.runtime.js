"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runDebugProxyStartCommand = runDebugProxyStartCommand;
exports.runDebugProxyRunCommand = runDebugProxyRunCommand;
exports.runDebugProxySessionsCommand = runDebugProxySessionsCommand;
exports.runDebugProxyQueryCommand = runDebugProxyQueryCommand;
exports.runDebugProxyCoverageCommand = runDebugProxyCoverageCommand;
exports.runDebugProxyPurgeCommand = runDebugProxyPurgeCommand;
exports.readDebugProxyBlobCommand = readDebugProxyBlobCommand;
const node_child_process_1 = require("node:child_process");
const node_crypto_1 = require("node:crypto");
const node_process_1 = __importDefault(require("node:process"));
const ca_js_1 = require("../proxy-capture/ca.js");
const coverage_js_1 = require("../proxy-capture/coverage.js");
const env_js_1 = require("../proxy-capture/env.js");
const proxy_server_js_1 = require("../proxy-capture/proxy-server.js");
const runtime_js_1 = require("../proxy-capture/runtime.js");
const store_sqlite_js_1 = require("../proxy-capture/store.sqlite.js");
async function runDebugProxyStartCommand(opts) {
    const settings = (0, env_js_1.resolveDebugProxySettings)();
    const store = (0, store_sqlite_js_1.getDebugProxyCaptureStore)(settings.dbPath, settings.blobDir);
    store.upsertSession({
        id: settings.sessionId,
        startedAt: Date.now(),
        mode: "proxy-start",
        sourceScope: "openclaw",
        sourceProcess: "openclaw",
        proxyUrl: settings.proxyUrl,
        dbPath: settings.dbPath,
        blobDir: settings.blobDir,
    });
    (0, runtime_js_1.initializeDebugProxyCapture)("proxy-start", settings);
    const ca = await (0, ca_js_1.ensureDebugProxyCa)(settings.certDir);
    const server = await (0, proxy_server_js_1.startDebugProxyServer)({
        host: opts.host,
        port: opts.port,
        settings,
    });
    node_process_1.default.stdout.write(`Debug proxy: ${server.proxyUrl}\n`);
    node_process_1.default.stdout.write(`CA cert: ${ca.certPath}\n`);
    node_process_1.default.stdout.write(`Capture DB: ${settings.dbPath}\n`);
    node_process_1.default.stdout.write("Press Ctrl+C to stop.\n");
    const shutdown = async () => {
        node_process_1.default.off("SIGINT", onSignal);
        node_process_1.default.off("SIGTERM", onSignal);
        await server.stop();
        if (settings.enabled) {
            (0, runtime_js_1.finalizeDebugProxyCapture)(settings);
        }
        else {
            store.endSession(settings.sessionId);
            (0, store_sqlite_js_1.closeDebugProxyCaptureStore)();
        }
        node_process_1.default.exit(0);
    };
    const onSignal = () => {
        void shutdown();
    };
    node_process_1.default.on("SIGINT", onSignal);
    node_process_1.default.on("SIGTERM", onSignal);
    await new Promise(() => undefined);
}
async function runDebugProxyRunCommand(opts) {
    if (opts.commandArgs.length === 0) {
        throw new Error("proxy run requires a command after --");
    }
    const sessionId = (0, node_crypto_1.randomUUID)();
    const baseSettings = (0, env_js_1.resolveDebugProxySettings)();
    const settings = {
        ...baseSettings,
        sessionId,
    };
    (0, store_sqlite_js_1.getDebugProxyCaptureStore)(settings.dbPath, settings.blobDir).upsertSession({
        id: sessionId,
        startedAt: Date.now(),
        mode: "proxy-run",
        sourceScope: "openclaw",
        sourceProcess: "openclaw",
        proxyUrl: undefined,
        dbPath: settings.dbPath,
        blobDir: settings.blobDir,
    });
    const server = await (0, proxy_server_js_1.startDebugProxyServer)({
        host: opts.host,
        port: opts.port,
        settings,
    });
    const [command, ...args] = opts.commandArgs;
    const childEnv = (0, env_js_1.applyDebugProxyEnv)(node_process_1.default.env, {
        proxyUrl: server.proxyUrl,
        sessionId,
        dbPath: settings.dbPath,
        blobDir: settings.blobDir,
        certDir: settings.certDir,
    });
    try {
        await new Promise((resolve, reject) => {
            const child = (0, node_child_process_1.spawn)(command, args, {
                stdio: "inherit",
                env: childEnv,
                cwd: node_process_1.default.cwd(),
            });
            child.once("error", reject);
            child.once("exit", (code, signal) => {
                node_process_1.default.exitCode = signal ? 1 : (code ?? 1);
                resolve();
            });
        });
    }
    finally {
        await server.stop();
        (0, store_sqlite_js_1.getDebugProxyCaptureStore)(settings.dbPath, settings.blobDir).endSession(sessionId);
    }
}
async function runDebugProxySessionsCommand(opts) {
    const settings = (0, env_js_1.resolveDebugProxySettings)();
    const sessions = (0, store_sqlite_js_1.getDebugProxyCaptureStore)(settings.dbPath, settings.blobDir).listSessions(opts.limit ?? 20);
    node_process_1.default.stdout.write(`${JSON.stringify(sessions, null, 2)}\n`);
    (0, store_sqlite_js_1.closeDebugProxyCaptureStore)();
}
async function runDebugProxyQueryCommand(opts) {
    const settings = (0, env_js_1.resolveDebugProxySettings)();
    const rows = (0, store_sqlite_js_1.getDebugProxyCaptureStore)(settings.dbPath, settings.blobDir).queryPreset(opts.preset, opts.sessionId);
    node_process_1.default.stdout.write(`${JSON.stringify(rows, null, 2)}\n`);
    (0, store_sqlite_js_1.closeDebugProxyCaptureStore)();
}
async function runDebugProxyCoverageCommand() {
    node_process_1.default.stdout.write(`${JSON.stringify((0, coverage_js_1.buildDebugProxyCoverageReport)(), null, 2)}\n`);
    (0, store_sqlite_js_1.closeDebugProxyCaptureStore)();
}
async function runDebugProxyPurgeCommand() {
    const settings = (0, env_js_1.resolveDebugProxySettings)();
    const result = (0, store_sqlite_js_1.getDebugProxyCaptureStore)(settings.dbPath, settings.blobDir).purgeAll();
    node_process_1.default.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    (0, store_sqlite_js_1.closeDebugProxyCaptureStore)();
}
async function readDebugProxyBlobCommand(opts) {
    const settings = (0, env_js_1.resolveDebugProxySettings)();
    const content = (0, store_sqlite_js_1.getDebugProxyCaptureStore)(settings.dbPath, settings.blobDir).readBlob(opts.blobId);
    if (content == null) {
        (0, store_sqlite_js_1.closeDebugProxyCaptureStore)();
        throw new Error(`Unknown blob: ${opts.blobId}`);
    }
    node_process_1.default.stdout.write(content);
    (0, store_sqlite_js_1.closeDebugProxyCaptureStore)();
}
