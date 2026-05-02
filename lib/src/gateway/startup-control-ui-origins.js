"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.maybeSeedControlUiAllowedOriginsAtStartup = maybeSeedControlUiAllowedOriginsAtStartup;
const gateway_control_ui_origins_js_1 = require("../config/gateway-control-ui-origins.js");
const net_js_1 = require("./net.js");
async function maybeSeedControlUiAllowedOriginsAtStartup(params) {
    const seeded = (0, gateway_control_ui_origins_js_1.ensureControlUiAllowedOriginsForNonLoopbackBind)(params.config, {
        isContainerEnvironment: net_js_1.isContainerEnvironment,
    });
    if (!seeded.seededOrigins || !seeded.bind) {
        return { config: params.config, persistedAllowedOriginsSeed: false };
    }
    try {
        await params.writeConfig(seeded.config);
        params.log.info(buildSeededOriginsInfoLog(seeded.seededOrigins, seeded.bind));
        return { config: seeded.config, persistedAllowedOriginsSeed: true };
    }
    catch (err) {
        params.log.warn(`gateway: failed to persist gateway.controlUi.allowedOrigins seed: ${String(err)}. The gateway will start with the in-memory value but config was not saved.`);
    }
    return { config: seeded.config, persistedAllowedOriginsSeed: false };
}
function buildSeededOriginsInfoLog(origins, bind) {
    return (`gateway: seeded gateway.controlUi.allowedOrigins ${JSON.stringify(origins)} ` +
        `for bind=${bind} (required since v2026.2.26; see issue #29385). ` +
        "Add other origins to gateway.controlUi.allowedOrigins if needed.");
}
