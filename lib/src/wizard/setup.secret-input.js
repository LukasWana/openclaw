"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSetupSecretInputString = resolveSetupSecretInputString;
const types_secrets_js_1 = require("../config/types.secrets.js");
const resolve_js_1 = require("../secrets/resolve.js");
function formatSecretResolutionError(error) {
    if (error instanceof Error && error.message.trim().length > 0) {
        return error.message;
    }
    return String(error);
}
async function resolveSetupSecretInputString(params) {
    const defaults = params.defaults ?? params.config.secrets?.defaults;
    const { ref } = (0, types_secrets_js_1.resolveSecretInputRef)({
        value: params.value,
        defaults,
    });
    if (ref) {
        try {
            return await (0, resolve_js_1.resolveSecretRefString)(ref, {
                config: params.config,
                env: params.env ?? process.env,
            });
        }
        catch (error) {
            throw new Error(`${params.path}: failed to resolve SecretRef "${ref.source}:${ref.provider}:${ref.id}": ${formatSecretResolutionError(error)}`, { cause: error });
        }
    }
    return (0, types_secrets_js_1.normalizeSecretInputString)(params.value);
}
