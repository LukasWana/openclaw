"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeDeviceMetadataForAuth = void 0;
exports.buildDeviceAuthPayload = buildDeviceAuthPayload;
exports.buildDeviceAuthPayloadV3 = buildDeviceAuthPayloadV3;
const device_metadata_normalization_js_1 = require("./device-metadata-normalization.js");
Object.defineProperty(exports, "normalizeDeviceMetadataForAuth", { enumerable: true, get: function () { return device_metadata_normalization_js_1.normalizeDeviceMetadataForAuth; } });
function buildDeviceAuthPayload(params) {
    const scopes = params.scopes.join(",");
    const token = params.token ?? "";
    return [
        "v2",
        params.deviceId,
        params.clientId,
        params.clientMode,
        params.role,
        scopes,
        String(params.signedAtMs),
        token,
        params.nonce,
    ].join("|");
}
function buildDeviceAuthPayloadV3(params) {
    const scopes = params.scopes.join(",");
    const token = params.token ?? "";
    const platform = (0, device_metadata_normalization_js_1.normalizeDeviceMetadataForAuth)(params.platform);
    const deviceFamily = (0, device_metadata_normalization_js_1.normalizeDeviceMetadataForAuth)(params.deviceFamily);
    return [
        "v3",
        params.deviceId,
        params.clientId,
        params.clientMode,
        params.role,
        scopes,
        String(params.signedAtMs),
        token,
        params.nonce,
        platform,
        deviceFamily,
    ].join("|");
}
