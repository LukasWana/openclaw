"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__resetModelCatalogCacheForTest = __resetModelCatalogCacheForTest;
exports.loadGatewayModelCatalog = loadGatewayModelCatalog;
const model_catalog_js_1 = require("../agents/model-catalog.js");
const config_js_1 = require("../config/config.js");
// Test-only escape hatch: model catalog is cached at module scope for the
// process lifetime, which is fine for the real gateway daemon, but makes
// isolated unit tests harder. Keep this intentionally obscure.
function __resetModelCatalogCacheForTest() {
    (0, model_catalog_js_1.resetModelCatalogCacheForTest)();
}
async function loadGatewayModelCatalog(params) {
    return await (0, model_catalog_js_1.loadModelCatalog)({ config: (params?.getConfig ?? config_js_1.getRuntimeConfig)() });
}
