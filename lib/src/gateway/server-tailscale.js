"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startGatewayTailscaleExposure = startGatewayTailscaleExposure;
const errors_js_1 = require("../infra/errors.js");
const tailscale_js_1 = require("../infra/tailscale.js");
async function startGatewayTailscaleExposure(params) {
    if (params.tailscaleMode === "off") {
        return null;
    }
    try {
        if (params.tailscaleMode === "serve") {
            await (0, tailscale_js_1.enableTailscaleServe)(params.port);
        }
        else {
            await (0, tailscale_js_1.enableTailscaleFunnel)(params.port);
        }
        const host = await (0, tailscale_js_1.getTailnetHostname)().catch(() => null);
        if (host) {
            const uiPath = params.controlUiBasePath ? `${params.controlUiBasePath}/` : "/";
            params.logTailscale.info(`${params.tailscaleMode} enabled: https://${host}${uiPath} (WS via wss://${host})`);
        }
        else {
            params.logTailscale.info(`${params.tailscaleMode} enabled`);
        }
    }
    catch (err) {
        params.logTailscale.warn(`${params.tailscaleMode} failed: ${(0, errors_js_1.formatErrorMessage)(err)}`);
    }
    if (!params.resetOnExit) {
        return null;
    }
    return async () => {
        try {
            if (params.tailscaleMode === "serve") {
                await (0, tailscale_js_1.disableTailscaleServe)();
            }
            else {
                await (0, tailscale_js_1.disableTailscaleFunnel)();
            }
        }
        catch (err) {
            params.logTailscale.warn(`${params.tailscaleMode} cleanup failed: ${(0, errors_js_1.formatErrorMessage)(err)}`);
        }
    };
}
