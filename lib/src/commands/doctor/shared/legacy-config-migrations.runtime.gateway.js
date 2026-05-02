"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEGACY_CONFIG_MIGRATIONS_RUNTIME_GATEWAY = void 0;
const gateway_control_ui_origins_js_1 = require("../../../config/gateway-control-ui-origins.js");
const legacy_shared_js_1 = require("../../../config/legacy.shared.js");
const paths_js_1 = require("../../../config/paths.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const GATEWAY_BIND_RULE = {
    path: ["gateway", "bind"],
    message: 'gateway.bind host aliases (for example 0.0.0.0/localhost) are legacy; use bind modes (lan/loopback/custom/tailnet/auto) instead. Run "openclaw doctor --fix".',
    match: (value) => isLegacyGatewayBindHostAlias(value),
    requireSourceLiteral: true,
};
function isLegacyGatewayBindHostAlias(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (!normalized) {
        return false;
    }
    if (normalized === "auto" ||
        normalized === "loopback" ||
        normalized === "lan" ||
        normalized === "tailnet" ||
        normalized === "custom") {
        return false;
    }
    return (normalized === "0.0.0.0" ||
        normalized === "::" ||
        normalized === "[::]" ||
        normalized === "*" ||
        normalized === "127.0.0.1" ||
        normalized === "localhost" ||
        normalized === "::1" ||
        normalized === "[::1]");
}
function escapeControlForLog(value) {
    return value.replace(/\r/g, "\\r").replace(/\n/g, "\\n").replace(/\t/g, "\\t");
}
exports.LEGACY_CONFIG_MIGRATIONS_RUNTIME_GATEWAY = [
    (0, legacy_shared_js_1.defineLegacyConfigMigration)({
        id: "gateway.controlUi.allowedOrigins-seed-for-non-loopback",
        describe: "Seed gateway.controlUi.allowedOrigins for existing non-loopback gateway installs",
        apply: (raw, changes) => {
            const gateway = (0, legacy_shared_js_1.getRecord)(raw.gateway);
            if (!gateway) {
                return;
            }
            const bind = gateway.bind;
            if (!(0, gateway_control_ui_origins_js_1.isGatewayNonLoopbackBindMode)(bind)) {
                return;
            }
            const controlUi = (0, legacy_shared_js_1.getRecord)(gateway.controlUi) ?? {};
            if ((0, gateway_control_ui_origins_js_1.hasConfiguredControlUiAllowedOrigins)({
                allowedOrigins: controlUi.allowedOrigins,
                dangerouslyAllowHostHeaderOriginFallback: controlUi.dangerouslyAllowHostHeaderOriginFallback,
            })) {
                return;
            }
            const port = (0, gateway_control_ui_origins_js_1.resolveGatewayPortWithDefault)(gateway.port, paths_js_1.DEFAULT_GATEWAY_PORT);
            const origins = (0, gateway_control_ui_origins_js_1.buildDefaultControlUiAllowedOrigins)({
                port,
                bind,
                customBindHost: typeof gateway.customBindHost === "string" ? gateway.customBindHost : undefined,
            });
            gateway.controlUi = { ...controlUi, allowedOrigins: origins };
            raw.gateway = gateway;
            changes.push(`Seeded gateway.controlUi.allowedOrigins ${JSON.stringify(origins)} for bind=${bind}. ` +
                "Required since v2026.2.26. Add other machine origins to gateway.controlUi.allowedOrigins if needed.");
        },
    }),
    (0, legacy_shared_js_1.defineLegacyConfigMigration)({
        id: "gateway.bind.host-alias->bind-mode",
        describe: "Normalize gateway.bind host aliases to supported bind modes",
        legacyRules: [GATEWAY_BIND_RULE],
        apply: (raw, changes) => {
            const gateway = (0, legacy_shared_js_1.getRecord)(raw.gateway);
            if (!gateway) {
                return;
            }
            const bindRaw = gateway.bind;
            if (typeof bindRaw !== "string") {
                return;
            }
            const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(bindRaw);
            if (!normalized) {
                return;
            }
            let mapped;
            if (normalized === "0.0.0.0" ||
                normalized === "::" ||
                normalized === "[::]" ||
                normalized === "*") {
                mapped = "lan";
            }
            else if (normalized === "127.0.0.1" ||
                normalized === "localhost" ||
                normalized === "::1" ||
                normalized === "[::1]") {
                mapped = "loopback";
            }
            if (!mapped || normalized === mapped) {
                return;
            }
            gateway.bind = mapped;
            raw.gateway = gateway;
            changes.push(`Normalized gateway.bind "${escapeControlForLog(bindRaw)}" → "${mapped}".`);
        },
    }),
];
