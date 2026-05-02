"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveControlUiLinks = resolveControlUiLinks;
const network_discovery_display_js_1 = require("../infra/network-discovery-display.js");
const control_ui_shared_js_1 = require("./control-ui-shared.js");
const net_js_1 = require("./net.js");
function resolveControlUiLinks(params) {
    const port = params.port;
    const bind = params.bind ?? "loopback";
    const customBindHost = params.customBindHost?.trim();
    const { tailnetIPv4 } = (0, network_discovery_display_js_1.inspectBestEffortPrimaryTailnetIPv4)();
    const host = (() => {
        if (bind === "custom" && customBindHost && (0, net_js_1.isValidIPv4)(customBindHost)) {
            return customBindHost;
        }
        if (bind === "tailnet" && tailnetIPv4) {
            return tailnetIPv4 ?? "127.0.0.1";
        }
        if (bind === "lan") {
            return (0, network_discovery_display_js_1.pickBestEffortPrimaryLanIPv4)() ?? "127.0.0.1";
        }
        return "127.0.0.1";
    })();
    const basePath = (0, control_ui_shared_js_1.normalizeControlUiBasePath)(params.basePath);
    const uiPath = basePath ? `${basePath}/` : "/";
    const wsPath = basePath ? basePath : "";
    return {
        httpUrl: `http://${host}:${port}${uiPath}`,
        wsUrl: `ws://${host}:${port}${wsPath}`,
    };
}
