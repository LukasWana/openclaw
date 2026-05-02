"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectTtsApiKeyAssignments = collectTtsApiKeyAssignments;
const runtime_shared_js_1 = require("./runtime-shared.js");
const shared_js_1 = require("./shared.js");
function collectProviderApiKeyAssignment(params) {
    (0, runtime_shared_js_1.collectSecretInputAssignment)({
        value: params.providerConfig.apiKey,
        path: `${params.pathPrefix}.providers.${params.providerId}.apiKey`,
        expected: "string",
        defaults: params.defaults,
        context: params.context,
        active: params.active,
        inactiveReason: params.inactiveReason,
        apply: (value) => {
            params.providerConfig.apiKey = value;
        },
    });
}
function collectTtsApiKeyAssignments(params) {
    const providers = params.tts.providers;
    if ((0, shared_js_1.isRecord)(providers)) {
        for (const [providerId, providerConfig] of Object.entries(providers)) {
            if (!(0, shared_js_1.isRecord)(providerConfig)) {
                continue;
            }
            collectProviderApiKeyAssignment({
                providerId,
                providerConfig,
                pathPrefix: params.pathPrefix,
                defaults: params.defaults,
                context: params.context,
                active: params.active,
                inactiveReason: params.inactiveReason,
            });
        }
        return;
    }
}
