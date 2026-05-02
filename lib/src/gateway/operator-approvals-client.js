"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createOperatorApprovalsGatewayClient = createOperatorApprovalsGatewayClient;
exports.withOperatorApprovalsGatewayClient = withOperatorApprovalsGatewayClient;
const client_bootstrap_js_1 = require("./client-bootstrap.js");
const client_js_1 = require("./client.js");
const client_info_js_1 = require("./protocol/client-info.js");
async function createOperatorApprovalsGatewayClient(params) {
    const bootstrap = await (0, client_bootstrap_js_1.resolveGatewayClientBootstrap)({
        config: params.config,
        gatewayUrl: params.gatewayUrl,
        env: process.env,
    });
    return new client_js_1.GatewayClient({
        url: bootstrap.url,
        token: bootstrap.auth.token,
        password: bootstrap.auth.password,
        clientName: client_info_js_1.GATEWAY_CLIENT_NAMES.GATEWAY_CLIENT,
        clientDisplayName: params.clientDisplayName,
        mode: client_info_js_1.GATEWAY_CLIENT_MODES.BACKEND,
        scopes: ["operator.approvals"],
        onEvent: params.onEvent,
        onHelloOk: params.onHelloOk,
        onConnectError: params.onConnectError,
        onClose: params.onClose,
    });
}
async function withOperatorApprovalsGatewayClient(params, run) {
    let readySettled = false;
    let resolveReady;
    let rejectReady;
    const ready = new Promise((resolve, reject) => {
        resolveReady = resolve;
        rejectReady = reject;
    });
    const markReady = () => {
        if (readySettled) {
            return;
        }
        readySettled = true;
        resolveReady();
    };
    const failReady = (err) => {
        if (readySettled) {
            return;
        }
        readySettled = true;
        rejectReady(err);
    };
    const gatewayClient = await createOperatorApprovalsGatewayClient({
        config: params.config,
        gatewayUrl: params.gatewayUrl,
        clientDisplayName: params.clientDisplayName,
        onHelloOk: () => {
            markReady();
        },
        onConnectError: (err) => {
            failReady(err);
        },
        onClose: (code, reason) => {
            failReady(new Error(`gateway closed (${code}): ${reason}`));
        },
    });
    try {
        gatewayClient.start();
        await ready;
        return await run(gatewayClient);
    }
    finally {
        await gatewayClient.stopAndWait().catch(() => {
            gatewayClient.stop();
        });
    }
}
