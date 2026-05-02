"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authChoicePluginProvidersRuntime = void 0;
const provider_wizard_js_1 = require("../../../plugins/provider-wizard.js");
const providers_js_1 = require("../../../plugins/providers.js");
const providers_runtime_js_1 = require("../../../plugins/providers.runtime.js");
exports.authChoicePluginProvidersRuntime = {
    resolveOwningPluginIdsForProvider: providers_js_1.resolveOwningPluginIdsForProvider,
    resolveProviderPluginChoice: provider_wizard_js_1.resolveProviderPluginChoice,
    resolvePluginProviders: providers_runtime_js_1.resolvePluginProviders,
};
