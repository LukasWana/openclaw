"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.webHandlers = void 0;
const index_js_1 = require("../../channels/plugins/index.js");
const index_js_2 = require("../protocol/index.js");
const ws_log_js_1 = require("../ws-log.js");
const WEB_LOGIN_METHODS = new Set(["web.login.start", "web.login.wait"]);
const resolveWebLoginProvider = () => (0, index_js_1.listChannelPlugins)().find((plugin) => (plugin.gatewayMethods ?? []).some((method) => WEB_LOGIN_METHODS.has(method))) ?? null;
function resolveAccountId(params) {
    return typeof params.accountId === "string"
        ? params.accountId
        : undefined;
}
function respondProviderUnavailable(respond) {
    respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, "web login provider is not available"));
}
function respondProviderUnsupported(respond, providerId) {
    respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `web login is not supported by provider ${providerId}`));
}
exports.webHandlers = {
    "web.login.start": async ({ params, respond, context }) => {
        if (!(0, index_js_2.validateWebLoginStartParams)(params)) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `invalid web.login.start params: ${(0, index_js_2.formatValidationErrors)(index_js_2.validateWebLoginStartParams.errors)}`));
            return;
        }
        try {
            const accountId = resolveAccountId(params);
            const provider = resolveWebLoginProvider();
            if (!provider) {
                respondProviderUnavailable(respond);
                return;
            }
            await context.stopChannel(provider.id, accountId);
            if (!provider.gateway?.loginWithQrStart) {
                respondProviderUnsupported(respond, provider.id);
                return;
            }
            const result = await provider.gateway.loginWithQrStart({
                force: Boolean(params.force),
                timeoutMs: typeof params.timeoutMs === "number"
                    ? params.timeoutMs
                    : undefined,
                verbose: Boolean(params.verbose),
                accountId,
            });
            respond(true, result, undefined);
        }
        catch (err) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.UNAVAILABLE, (0, ws_log_js_1.formatForLog)(err)));
        }
    },
    "web.login.wait": async ({ params, respond, context }) => {
        if (!(0, index_js_2.validateWebLoginWaitParams)(params)) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `invalid web.login.wait params: ${(0, index_js_2.formatValidationErrors)(index_js_2.validateWebLoginWaitParams.errors)}`));
            return;
        }
        try {
            const accountId = resolveAccountId(params);
            const provider = resolveWebLoginProvider();
            if (!provider) {
                respondProviderUnavailable(respond);
                return;
            }
            if (!provider.gateway?.loginWithQrWait) {
                respondProviderUnsupported(respond, provider.id);
                return;
            }
            const result = await provider.gateway.loginWithQrWait({
                timeoutMs: typeof params.timeoutMs === "number"
                    ? params.timeoutMs
                    : undefined,
                accountId,
            });
            if (result.connected) {
                await context.startChannel(provider.id, accountId);
            }
            respond(true, result, undefined);
        }
        catch (err) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.UNAVAILABLE, (0, ws_log_js_1.formatForLog)(err)));
        }
    },
};
