"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPluginSourceLoader = createPluginSourceLoader;
const jiti_loader_cache_js_1 = require("./jiti-loader-cache.js");
function shouldProfilePluginSourceLoader() {
    return process.env.OPENCLAW_PLUGIN_LOAD_PROFILE === "1";
}
function createPluginSourceLoader() {
    const loaders = new Map();
    return (modulePath) => {
        const jiti = (0, jiti_loader_cache_js_1.getCachedPluginJitiLoader)({
            cache: loaders,
            modulePath,
            importerUrl: import.meta.url,
            jitiFilename: import.meta.url,
        });
        if (!shouldProfilePluginSourceLoader()) {
            return jiti(modulePath);
        }
        const startMs = performance.now();
        try {
            return jiti(modulePath);
        }
        finally {
            console.error(`[plugin-load-profile] phase=source-loader plugin=(direct) elapsedMs=${(performance.now() - startMs).toFixed(1)} source=${modulePath}`);
        }
    };
}
