"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAuthProfileDisplayLabel = resolveAuthProfileDisplayLabel;
const identity_js_1 = require("./identity.js");
function resolveAuthProfileDisplayLabel(params) {
    const { displayName, email } = (0, identity_js_1.resolveAuthProfileMetadata)(params);
    if (displayName) {
        return `${params.profileId} (${displayName})`;
    }
    if (email) {
        return `${params.profileId} (${email})`;
    }
    return params.profileId;
}
