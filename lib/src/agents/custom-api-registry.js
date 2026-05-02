"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCustomApiRegistrySourceId = getCustomApiRegistrySourceId;
exports.ensureCustomApiRegistered = ensureCustomApiRegistered;
const pi_ai_1 = require("@mariozechner/pi-ai");
const CUSTOM_API_SOURCE_PREFIX = "openclaw-custom-api:";
function getCustomApiRegistrySourceId(api) {
    return `${CUSTOM_API_SOURCE_PREFIX}${api}`;
}
function ensureCustomApiRegistered(api, streamFn) {
    if ((0, pi_ai_1.getApiProvider)(api)) {
        return false;
    }
    (0, pi_ai_1.registerApiProvider)({
        api,
        stream: (model, context, options) => streamFn(model, context, options),
        streamSimple: (model, context, options) => streamFn(model, context, options),
    }, getCustomApiRegistrySourceId(api));
    return true;
}
