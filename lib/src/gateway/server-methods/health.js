"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.healthHandlers = void 0;
const status_js_1 = require("../../commands/status.js");
const index_js_1 = require("../protocol/index.js");
const server_constants_js_1 = require("../server-constants.js");
const server_utils_js_1 = require("../server-utils.js");
const ws_log_js_1 = require("../ws-log.js");
const ADMIN_SCOPE = "operator.admin";
exports.healthHandlers = {
    health: async ({ respond, context, params }) => {
        const { getHealthCache, refreshHealthSnapshot, logHealth } = context;
        const wantsProbe = params?.probe === true;
        const now = Date.now();
        const cached = getHealthCache();
        if (!wantsProbe && cached && now - cached.ts < server_constants_js_1.HEALTH_REFRESH_INTERVAL_MS) {
            respond(true, cached, undefined, { cached: true });
            void refreshHealthSnapshot({ probe: false }).catch((err) => logHealth.error(`background health refresh failed: ${(0, server_utils_js_1.formatError)(err)}`));
            return;
        }
        try {
            const snap = await refreshHealthSnapshot({ probe: wantsProbe });
            respond(true, snap, undefined);
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, (0, ws_log_js_1.formatForLog)(err)));
        }
    },
    status: async ({ respond, client }) => {
        const scopes = Array.isArray(client?.connect?.scopes) ? client.connect.scopes : [];
        const status = await (0, status_js_1.getStatusSummary)({
            includeSensitive: scopes.includes(ADMIN_SCOPE),
        });
        respond(true, status, undefined);
    },
};
