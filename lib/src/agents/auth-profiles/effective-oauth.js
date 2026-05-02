"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveEffectiveOAuthCredential = resolveEffectiveOAuthCredential;
const constants_js_1 = require("./constants.js");
const external_cli_sync_js_1 = require("./external-cli-sync.js");
function resolveEffectiveOAuthCredential(params) {
    const imported = (0, external_cli_sync_js_1.readExternalCliBootstrapCredential)({
        profileId: params.profileId,
        credential: params.credential,
    });
    if (!imported) {
        return params.credential;
    }
    if ((0, external_cli_sync_js_1.hasUsableOAuthCredential)(params.credential)) {
        constants_js_1.log.debug("resolved oauth credential from canonical local store", {
            profileId: params.profileId,
            provider: params.credential.provider,
            localExpires: params.credential.expires,
            externalExpires: imported.expires,
        });
        return params.credential;
    }
    const shouldBootstrap = (0, external_cli_sync_js_1.shouldBootstrapFromExternalCliCredential)({
        existing: params.credential,
        imported,
    });
    if (shouldBootstrap) {
        constants_js_1.log.debug("resolved oauth credential from external cli bootstrap", {
            profileId: params.profileId,
            provider: imported.provider,
            localExpires: params.credential.expires,
            externalExpires: imported.expires,
        });
        return imported;
    }
    return params.credential;
}
