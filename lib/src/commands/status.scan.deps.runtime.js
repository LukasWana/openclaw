"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTailnetHostname = void 0;
exports.getMemorySearchManager = getMemorySearchManager;
const tailscale_js_1 = require("../infra/tailscale.js");
Object.defineProperty(exports, "getTailnetHostname", { enumerable: true, get: function () { return tailscale_js_1.getTailnetHostname; } });
const memory_runtime_js_1 = require("../plugins/memory-runtime.js");
async function getMemorySearchManager(params) {
    const { manager } = await (0, memory_runtime_js_1.getActiveMemorySearchManager)(params);
    if (!manager) {
        return { manager: null };
    }
    return {
        manager: {
            async probeVectorAvailability() {
                return await manager.probeVectorAvailability();
            },
            status() {
                return manager.status();
            },
            close: manager.close ? async () => await manager.close?.() : undefined,
        },
    };
}
