"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runtimeWebToolsFallbackProviders = void 0;
const web_fetch_providers_runtime_js_1 = require("../plugins/web-fetch-providers.runtime.js");
const web_search_providers_runtime_js_1 = require("../plugins/web-search-providers.runtime.js");
exports.runtimeWebToolsFallbackProviders = {
    resolvePluginWebFetchProviders: web_fetch_providers_runtime_js_1.resolvePluginWebFetchProviders,
    resolvePluginWebSearchProviders: web_search_providers_runtime_js_1.resolvePluginWebSearchProviders,
};
