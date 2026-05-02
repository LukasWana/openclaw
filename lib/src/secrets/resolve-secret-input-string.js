"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSecretInputString = resolveSecretInputString;
const types_secrets_js_1 = require("../config/types.secrets.js");
const resolve_js_1 = require("./resolve.js");
async function resolveSecretInputString(params) {
    const normalize = params.normalize ?? types_secrets_js_1.normalizeSecretInputString;
    const { ref } = (0, types_secrets_js_1.resolveSecretInputRef)({
        value: params.value,
        defaults: params.defaults ?? params.config.secrets?.defaults,
    });
    if (!ref) {
        return normalize(params.value);
    }
    let resolved;
    try {
        resolved = await (0, resolve_js_1.resolveSecretRefString)(ref, {
            config: params.config,
            env: params.env,
        });
    }
    catch (error) {
        if (params.onResolveRefError) {
            return params.onResolveRefError(error, ref);
        }
        throw error;
    }
    return normalize(resolved);
}
