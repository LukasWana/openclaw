"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAuthProfileFieldSpec = getAuthProfileFieldSpec;
exports.iterateAuthProfileCredentials = iterateAuthProfileCredentials;
const shared_js_1 = require("./shared.js");
const target_registry_js_1 = require("./target-registry.js");
function getAuthProfileFieldName(pathPattern) {
    const segments = pathPattern.split(".").filter(Boolean);
    return segments[segments.length - 1] ?? "";
}
const AUTH_PROFILE_FIELD_SPEC_BY_TYPE = (() => {
    const defaults = {
        api_key: { valueField: "key", refField: "keyRef" },
        token: { valueField: "token", refField: "tokenRef" },
    };
    for (const target of (0, target_registry_js_1.listAuthProfileSecretTargetEntries)()) {
        if (!target.authProfileType) {
            continue;
        }
        defaults[target.authProfileType] = {
            valueField: getAuthProfileFieldName(target.pathPattern),
            refField: target.refPathPattern !== undefined
                ? getAuthProfileFieldName(target.refPathPattern)
                : defaults[target.authProfileType].refField,
        };
    }
    return defaults;
})();
function getAuthProfileFieldSpec(type) {
    return AUTH_PROFILE_FIELD_SPEC_BY_TYPE[type];
}
function toSecretCredentialVisit(params) {
    const spec = getAuthProfileFieldSpec(params.kind);
    return {
        kind: params.kind,
        profileId: params.profileId,
        provider: params.provider,
        profile: params.profile,
        valueField: spec.valueField,
        refField: spec.refField,
        value: params.profile[spec.valueField],
        refValue: params.profile[spec.refField],
    };
}
function* iterateAuthProfileCredentials(profiles) {
    for (const [profileId, value] of Object.entries(profiles)) {
        if (!(0, shared_js_1.isRecord)(value) || !(0, shared_js_1.isNonEmptyString)(value.provider)) {
            continue;
        }
        const provider = value.provider;
        if (value.type === "api_key" || value.type === "token") {
            yield toSecretCredentialVisit({
                kind: value.type,
                profileId,
                provider,
                profile: value,
            });
            continue;
        }
        if (value.type === "oauth") {
            yield {
                kind: "oauth",
                profileId,
                provider,
                profile: value,
                hasAccess: (0, shared_js_1.isNonEmptyString)(value.access),
                hasRefresh: (0, shared_js_1.isNonEmptyString)(value.refresh),
            };
        }
    }
}
