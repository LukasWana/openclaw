"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listenGatewayHttpServer = listenGatewayHttpServer;
const gateway_lock_js_1 = require("../../infra/gateway-lock.js");
const utils_js_1 = require("../../utils.js");
const EADDRINUSE_MAX_RETRIES = 4;
const EADDRINUSE_RETRY_INTERVAL_MS = 500;
async function closeServerQuietly(httpServer) {
    await new Promise((resolve) => {
        try {
            httpServer.close(() => resolve());
        }
        catch {
            resolve();
        }
    });
}
async function listenGatewayHttpServer(params) {
    const { httpServer, bindHost, port } = params;
    for (let attempt = 0;; attempt++) {
        try {
            await new Promise((resolve, reject) => {
                const onError = (err) => {
                    httpServer.off("listening", onListening);
                    reject(err);
                };
                const onListening = () => {
                    httpServer.off("error", onError);
                    resolve();
                };
                httpServer.once("error", onError);
                httpServer.once("listening", onListening);
                httpServer.listen(port, bindHost);
            });
            return; // bound successfully
        }
        catch (err) {
            const code = err.code;
            if (code === "EADDRINUSE" && attempt < EADDRINUSE_MAX_RETRIES) {
                // Port may still be in TIME_WAIT after a recent process exit; retry.
                await closeServerQuietly(httpServer);
                await (0, utils_js_1.sleep)(EADDRINUSE_RETRY_INTERVAL_MS);
                continue;
            }
            if (code === "EADDRINUSE") {
                throw new gateway_lock_js_1.GatewayLockError(`another gateway instance is already listening on ws://${bindHost}:${port}`, err);
            }
            throw new gateway_lock_js_1.GatewayLockError(`failed to bind gateway socket on ws://${bindHost}:${port}: ${String(err)}`, err);
        }
    }
}
