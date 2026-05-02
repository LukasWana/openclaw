"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requestExecHostViaSocket = requestExecHostViaSocket;
const node_crypto_1 = __importDefault(require("node:crypto"));
const jsonl_socket_js_1 = require("./jsonl-socket.js");
async function requestExecHostViaSocket(params) {
    const { socketPath, token, request } = params;
    if (!socketPath || !token) {
        return null;
    }
    const timeoutMs = params.timeoutMs ?? 20000;
    const requestJson = JSON.stringify(request);
    const nonce = node_crypto_1.default.randomBytes(16).toString("hex");
    const ts = Date.now();
    const hmac = node_crypto_1.default
        .createHmac("sha256", token)
        .update(`${nonce}:${ts}:${requestJson}`)
        .digest("hex");
    const payload = JSON.stringify({
        type: "exec",
        id: node_crypto_1.default.randomUUID(),
        nonce,
        ts,
        hmac,
        requestJson,
    });
    return await (0, jsonl_socket_js_1.requestJsonlSocket)({
        socketPath,
        requestLine: payload,
        timeoutMs,
        accept: (value) => {
            const msg = value;
            if (msg?.type !== "exec-res") {
                return undefined;
            }
            if (msg.ok === true && msg.payload) {
                return { ok: true, payload: msg.payload };
            }
            if (msg.ok === false && msg.error) {
                return { ok: false, error: msg.error };
            }
            return null;
        },
    });
}
