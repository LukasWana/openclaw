"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requestJsonlSocket = requestJsonlSocket;
const node_net_1 = __importDefault(require("node:net"));
const node_timers_1 = require("node:timers");
/**
 * Sends one JSONL request line, half-closes the write side, and waits for an accepted response line.
 */
async function requestJsonlSocket(params) {
    const { socketPath, requestLine, timeoutMs, accept } = params;
    return await new Promise((resolve) => {
        const client = new node_net_1.default.Socket();
        let settled = false;
        let buffer = "";
        const finish = (value) => {
            if (settled) {
                return;
            }
            settled = true;
            try {
                client.destroy();
            }
            catch {
                // ignore
            }
            resolve(value);
        };
        const timer = (0, node_timers_1.setTimeout)(() => finish(null), timeoutMs);
        client.on("error", () => finish(null));
        client.connect(socketPath, () => {
            client.end(`${requestLine}\n`);
        });
        client.on("data", (data) => {
            buffer += data.toString("utf8");
            let idx = buffer.indexOf("\n");
            while (idx !== -1) {
                const line = buffer.slice(0, idx).trim();
                buffer = buffer.slice(idx + 1);
                idx = buffer.indexOf("\n");
                if (!line) {
                    continue;
                }
                try {
                    const msg = JSON.parse(line);
                    const result = accept(msg);
                    if (result === undefined) {
                        continue;
                    }
                    (0, node_timers_1.clearTimeout)(timer);
                    finish(result);
                    return;
                }
                catch {
                    // ignore
                }
            }
        });
    });
}
