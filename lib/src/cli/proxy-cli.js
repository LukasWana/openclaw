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
exports.registerProxyCli = registerProxyCli;
let proxyCliRuntimePromise;
async function loadProxyCliRuntime() {
    proxyCliRuntimePromise ?? (proxyCliRuntimePromise = Promise.resolve().then(() => __importStar(require("./proxy-cli.runtime.js"))));
    return await proxyCliRuntimePromise;
}
function parseOptionalNumber(value) {
    if (!value) {
        return undefined;
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
}
function registerProxyCli(program) {
    const proxy = program
        .command("proxy")
        .description("Run the OpenClaw debug proxy and inspect captured traffic");
    proxy
        .command("start")
        .description("Start the local explicit debug proxy")
        .option("--host <host>", "Bind host", "127.0.0.1")
        .option("--port <port>", "Bind port", parseOptionalNumber)
        .action(async (opts) => {
        const runtime = await loadProxyCliRuntime();
        await runtime.runDebugProxyStartCommand(opts);
    });
    proxy
        .command("run")
        .description("Run a child command with OpenClaw debug proxy capture enabled")
        .allowUnknownOption(true)
        .allowExcessArguments(true)
        .option("--host <host>", "Bind host", "127.0.0.1")
        .option("--port <port>", "Bind port", parseOptionalNumber)
        .argument("[cmd...]", "Command to run after --")
        .action(async (cmd, opts) => {
        const runtime = await loadProxyCliRuntime();
        await runtime.runDebugProxyRunCommand({
            host: opts.host,
            port: opts.port,
            commandArgs: cmd,
        });
    });
    proxy
        .command("coverage")
        .description("Report current debug proxy transport coverage and remaining gaps")
        .action(async () => {
        const runtime = await loadProxyCliRuntime();
        await runtime.runDebugProxyCoverageCommand();
    });
    proxy
        .command("sessions")
        .description("List recent capture sessions")
        .option("--limit <count>", "Maximum sessions to show", parseOptionalNumber)
        .action(async (opts) => {
        const runtime = await loadProxyCliRuntime();
        await runtime.runDebugProxySessionsCommand(opts);
    });
    proxy
        .command("query")
        .description("Run a built-in query preset against captured traffic")
        .requiredOption("--preset <name>", "Query preset: double-sends, retry-storms, cache-busting, ws-duplicate-frames, missing-ack, error-bursts")
        .option("--session <id>", "Restrict to a capture session id")
        .action(async (opts) => {
        const runtime = await loadProxyCliRuntime();
        await runtime.runDebugProxyQueryCommand({
            preset: opts.preset,
            sessionId: opts.session,
        });
    });
    proxy
        .command("blob")
        .description("Read a captured payload blob by id")
        .requiredOption("--id <blobId>", "Blob id")
        .action(async (opts) => {
        const runtime = await loadProxyCliRuntime();
        await runtime.readDebugProxyBlobCommand({ blobId: opts.id });
    });
    proxy
        .command("purge")
        .description("Delete all captured traffic metadata and blobs")
        .action(async () => {
        const runtime = await loadProxyCliRuntime();
        await runtime.runDebugProxyPurgeCommand();
    });
}
