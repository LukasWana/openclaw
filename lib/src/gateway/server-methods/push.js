"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pushHandlers = void 0;
const config_js_1 = require("../../config/config.js");
const push_apns_js_1 = require("../../infra/push-apns.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const index_js_1 = require("../protocol/index.js");
const nodes_helpers_js_1 = require("./nodes.helpers.js");
const record_shared_js_1 = require("./record-shared.js");
exports.pushHandlers = {
    "push.test": async ({ params, respond }) => {
        if (!(0, index_js_1.validatePushTestParams)(params)) {
            (0, nodes_helpers_js_1.respondInvalidParams)({
                respond,
                method: "push.test",
                validator: index_js_1.validatePushTestParams,
            });
            return;
        }
        const nodeId = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(params.nodeId) ?? "";
        if (!nodeId) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "nodeId required"));
            return;
        }
        const title = (0, record_shared_js_1.normalizeTrimmedString)(params.title) ?? "OpenClaw";
        const body = (0, record_shared_js_1.normalizeTrimmedString)(params.body) ?? `Push test for node ${nodeId}`;
        await (0, nodes_helpers_js_1.respondUnavailableOnThrow)(respond, async () => {
            const registration = await (0, push_apns_js_1.loadApnsRegistration)(nodeId);
            if (!registration) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `node ${nodeId} has no APNs registration (connect iOS node first)`));
                return;
            }
            const overrideEnvironment = (0, push_apns_js_1.normalizeApnsEnvironment)(params.environment);
            const result = registration.transport === "direct"
                ? await (async () => {
                    const auth = await (0, push_apns_js_1.resolveApnsAuthConfigFromEnv)(process.env);
                    if (!auth.ok) {
                        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, auth.error));
                        return null;
                    }
                    return await (0, push_apns_js_1.sendApnsAlert)({
                        registration: {
                            ...registration,
                            environment: overrideEnvironment ?? registration.environment,
                        },
                        nodeId,
                        title,
                        body,
                        auth: auth.value,
                    });
                })()
                : await (async () => {
                    const relay = (0, push_apns_js_1.resolveApnsRelayConfigFromEnv)(process.env, (0, config_js_1.loadConfig)().gateway);
                    if (!relay.ok) {
                        respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, relay.error));
                        return null;
                    }
                    return await (0, push_apns_js_1.sendApnsAlert)({
                        registration,
                        nodeId,
                        title,
                        body,
                        relayConfig: relay.value,
                    });
                })();
            if (!result) {
                return;
            }
            if ((0, push_apns_js_1.shouldClearStoredApnsRegistration)({
                registration,
                result,
                overrideEnvironment,
            })) {
                await (0, push_apns_js_1.clearApnsRegistrationIfCurrent)({
                    nodeId,
                    registration,
                });
            }
            respond(true, result, undefined);
        });
    },
};
