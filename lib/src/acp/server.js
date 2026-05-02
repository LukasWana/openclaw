#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.serveAcpGateway = serveAcpGateway;
const node_stream_1 = require("node:stream");
const node_url_1 = require("node:url");
const sdk_1 = require("@agentclientprotocol/sdk");
const config_js_1 = require("../config/config.js");
const client_bootstrap_js_1 = require("../gateway/client-bootstrap.js");
const client_js_1 = require("../gateway/client.js");
const client_info_js_1 = require("../gateway/protocol/client-info.js");
const is_main_js_1 = require("../infra/is-main.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const secret_file_js_1 = require("./secret-file.js");
const translator_js_1 = require("./translator.js");
const types_js_1 = require("./types.js");
async function serveAcpGateway(opts = {}) {
    const cfg = (0, config_js_1.loadConfig)();
    const bootstrap = await (0, client_bootstrap_js_1.resolveGatewayClientBootstrap)({
        config: cfg,
        gatewayUrl: opts.gatewayUrl,
        explicitAuth: {
            token: opts.gatewayToken,
            password: opts.gatewayPassword,
        },
        env: process.env,
    });
    let agent = null;
    let onClosed;
    const closed = new Promise((resolve) => {
        onClosed = resolve;
    });
    let stopped = false;
    let onGatewayReadyResolve;
    let onGatewayReadyReject;
    let gatewayReadySettled = false;
    const gatewayReady = new Promise((resolve, reject) => {
        onGatewayReadyResolve = resolve;
        onGatewayReadyReject = reject;
    });
    const resolveGatewayReady = () => {
        if (gatewayReadySettled) {
            return;
        }
        gatewayReadySettled = true;
        onGatewayReadyResolve();
    };
    const rejectGatewayReady = (err) => {
        if (gatewayReadySettled) {
            return;
        }
        gatewayReadySettled = true;
        onGatewayReadyReject(err instanceof Error ? err : new Error(String(err)));
    };
    const gateway = new client_js_1.GatewayClient({
        url: bootstrap.url,
        token: bootstrap.auth.token,
        password: bootstrap.auth.password,
        clientName: client_info_js_1.GATEWAY_CLIENT_NAMES.CLI,
        clientDisplayName: "ACP",
        clientVersion: "acp",
        mode: client_info_js_1.GATEWAY_CLIENT_MODES.CLI,
        onEvent: (evt) => {
            void agent?.handleGatewayEvent(evt);
        },
        onHelloOk: () => {
            resolveGatewayReady();
            agent?.handleGatewayReconnect();
        },
        onConnectError: (err) => {
            rejectGatewayReady(err);
        },
        onClose: (code, reason) => {
            if (!stopped) {
                rejectGatewayReady(new Error(`gateway closed before ready (${code}): ${reason}`));
            }
            agent?.handleGatewayDisconnect(`${code}: ${reason}`);
            // Resolve only on intentional shutdown (gateway.stop() sets closed
            // which skips scheduleReconnect, then fires onClose).  Transient
            // disconnects are followed by automatic reconnect attempts.
            if (stopped) {
                onClosed();
            }
        },
    });
    const shutdown = () => {
        if (stopped) {
            return;
        }
        stopped = true;
        resolveGatewayReady();
        gateway.stop();
        // If no WebSocket is active (e.g. between reconnect attempts),
        // gateway.stop() won't trigger onClose, so resolve directly.
        onClosed();
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
    // Start gateway first and wait for hello before accepting ACP requests.
    gateway.start();
    await gatewayReady.catch((err) => {
        shutdown();
        throw err;
    });
    if (stopped) {
        return closed;
    }
    const input = node_stream_1.Writable.toWeb(process.stdout);
    const output = node_stream_1.Readable.toWeb(process.stdin);
    const stream = (0, sdk_1.ndJsonStream)(input, output);
    const _connection = new sdk_1.AgentSideConnection((conn) => {
        agent = new translator_js_1.AcpGatewayAgent(conn, gateway, opts);
        agent.start();
        return agent;
    }, stream);
    return closed;
}
function parseArgs(args) {
    const opts = {};
    let tokenFile;
    let passwordFile;
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (arg === "--url" || arg === "--gateway-url") {
            opts.gatewayUrl = args[i + 1];
            i += 1;
            continue;
        }
        if (arg === "--token" || arg === "--gateway-token") {
            opts.gatewayToken = args[i + 1];
            i += 1;
            continue;
        }
        if (arg === "--token-file" || arg === "--gateway-token-file") {
            tokenFile = args[i + 1];
            i += 1;
            continue;
        }
        if (arg === "--password" || arg === "--gateway-password") {
            opts.gatewayPassword = args[i + 1];
            i += 1;
            continue;
        }
        if (arg === "--password-file" || arg === "--gateway-password-file") {
            passwordFile = args[i + 1];
            i += 1;
            continue;
        }
        if (arg === "--session") {
            opts.defaultSessionKey = args[i + 1];
            i += 1;
            continue;
        }
        if (arg === "--session-label") {
            opts.defaultSessionLabel = args[i + 1];
            i += 1;
            continue;
        }
        if (arg === "--require-existing") {
            opts.requireExistingSession = true;
            continue;
        }
        if (arg === "--reset-session") {
            opts.resetSession = true;
            continue;
        }
        if (arg === "--no-prefix-cwd") {
            opts.prefixCwd = false;
            continue;
        }
        if (arg === "--provenance") {
            const provenanceMode = (0, types_js_1.normalizeAcpProvenanceMode)(args[i + 1]);
            if (!provenanceMode) {
                throw new Error("Invalid --provenance value. Use off, meta, or meta+receipt.");
            }
            opts.provenanceMode = provenanceMode;
            i += 1;
            continue;
        }
        if (arg === "--verbose" || arg === "-v") {
            opts.verbose = true;
            continue;
        }
        if (arg === "--help" || arg === "-h") {
            printHelp();
            process.exit(0);
        }
    }
    const gatewayToken = (0, string_coerce_js_1.normalizeOptionalString)(opts.gatewayToken);
    const gatewayPassword = (0, string_coerce_js_1.normalizeOptionalString)(opts.gatewayPassword);
    const normalizedTokenFile = (0, string_coerce_js_1.normalizeOptionalString)(tokenFile);
    const normalizedPasswordFile = (0, string_coerce_js_1.normalizeOptionalString)(passwordFile);
    if (gatewayToken && normalizedTokenFile) {
        throw new Error("Use either --token or --token-file.");
    }
    if (gatewayPassword && normalizedPasswordFile) {
        throw new Error("Use either --password or --password-file.");
    }
    if (normalizedTokenFile) {
        opts.gatewayToken = (0, secret_file_js_1.readSecretFromFile)(normalizedTokenFile, "Gateway token");
    }
    if (normalizedPasswordFile) {
        opts.gatewayPassword = (0, secret_file_js_1.readSecretFromFile)(normalizedPasswordFile, "Gateway password");
    }
    return opts;
}
function printHelp() {
    console.log(`Usage: openclaw acp [options]

Gateway-backed ACP server for IDE integration.

Options:
  --url <url>             Gateway WebSocket URL
  --token <token>         Gateway auth token
  --token-file <path>     Read gateway auth token from file
  --password <password>   Gateway auth password
  --password-file <path>  Read gateway auth password from file
  --session <key>         Default session key (e.g. "agent:main:main")
  --session-label <label> Default session label to resolve
  --require-existing      Fail if the session key/label does not exist
  --reset-session         Reset the session key before first use
  --no-prefix-cwd         Do not prefix prompts with the working directory
  --provenance <mode>     ACP provenance mode: off, meta, or meta+receipt
  --verbose, -v           Verbose logging to stderr
  --help, -h              Show this help message
`);
}
if ((0, is_main_js_1.isMainModule)({ currentFile: (0, node_url_1.fileURLToPath)(import.meta.url) })) {
    const argv = process.argv.slice(2);
    if (argv.includes("--token") || argv.includes("--gateway-token")) {
        console.error("Warning: --token can be exposed via process listings. Prefer --token-file or OPENCLAW_GATEWAY_TOKEN.");
    }
    if (argv.includes("--password") || argv.includes("--gateway-password")) {
        console.error("Warning: --password can be exposed via process listings. Prefer --password-file or OPENCLAW_GATEWAY_PASSWORD.");
    }
    const opts = parseArgs(argv);
    serveAcpGateway(opts).catch((err) => {
        console.error(String(err));
        process.exit(1);
    });
}
