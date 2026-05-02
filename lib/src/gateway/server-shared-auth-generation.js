"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.disconnectStaleSharedGatewayAuthClients = disconnectStaleSharedGatewayAuthClients;
exports.disconnectAllSharedGatewayAuthClients = disconnectAllSharedGatewayAuthClients;
exports.getRequiredSharedGatewaySessionGeneration = getRequiredSharedGatewaySessionGeneration;
exports.setCurrentSharedGatewaySessionGeneration = setCurrentSharedGatewaySessionGeneration;
exports.enforceSharedGatewaySessionGenerationForConfigWrite = enforceSharedGatewaySessionGenerationForConfigWrite;
const config_reload_js_1 = require("./config-reload.js");
function disconnectStaleSharedGatewayAuthClients(params) {
    for (const gatewayClient of params.clients) {
        if (!gatewayClient.usesSharedGatewayAuth) {
            continue;
        }
        if (gatewayClient.sharedGatewaySessionGeneration === params.expectedGeneration) {
            continue;
        }
        try {
            gatewayClient.socket.close(4001, "gateway auth changed");
        }
        catch {
            /* ignore */
        }
    }
}
function disconnectAllSharedGatewayAuthClients(clients) {
    for (const gatewayClient of clients) {
        if (!gatewayClient.usesSharedGatewayAuth) {
            continue;
        }
        try {
            gatewayClient.socket.close(4001, "gateway auth changed");
        }
        catch {
            /* ignore */
        }
    }
}
function getRequiredSharedGatewaySessionGeneration(state) {
    return state.required === null ? state.current : state.required;
}
function setCurrentSharedGatewaySessionGeneration(state, nextGeneration) {
    const previousGeneration = state.current;
    state.current = nextGeneration;
    if (state.required === nextGeneration) {
        state.required = null;
        return;
    }
    if (state.required !== null && previousGeneration !== nextGeneration) {
        state.required = null;
    }
}
function enforceSharedGatewaySessionGenerationForConfigWrite(params) {
    const reloadMode = (0, config_reload_js_1.resolveGatewayReloadSettings)(params.nextConfig).mode;
    const nextSharedGatewaySessionGeneration = params.resolveRuntimeSnapshotGeneration();
    if (reloadMode === "off") {
        params.state.current = nextSharedGatewaySessionGeneration;
        params.state.required = nextSharedGatewaySessionGeneration;
        disconnectStaleSharedGatewayAuthClients({
            clients: params.clients,
            expectedGeneration: nextSharedGatewaySessionGeneration,
        });
        return;
    }
    params.state.required = null;
    setCurrentSharedGatewaySessionGeneration(params.state, nextSharedGatewaySessionGeneration);
    disconnectStaleSharedGatewayAuthClients({
        clients: params.clients,
        expectedGeneration: nextSharedGatewaySessionGeneration,
    });
}
