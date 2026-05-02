"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectAuthStoreAssignments = collectAuthStoreAssignments;
const policy_js_1 = require("../agents/auth-profiles/policy.js");
const types_secrets_js_1 = require("../config/types.secrets.js");
const runtime_shared_js_1 = require("./runtime-shared.js");
const shared_js_1 = require("./shared.js");
function collectApiKeyProfileAssignment(params) {
    const { explicitRef: keyRef, inlineRef: inlineKeyRef, ref: resolvedKeyRef, } = (0, types_secrets_js_1.resolveSecretInputRef)({
        value: params.profile.key,
        refValue: params.profile.keyRef,
        defaults: params.defaults,
    });
    if (!resolvedKeyRef) {
        return;
    }
    if (!keyRef && inlineKeyRef) {
        params.profile.keyRef = inlineKeyRef;
    }
    if (keyRef && (0, shared_js_1.isNonEmptyString)(params.profile.key)) {
        (0, runtime_shared_js_1.pushWarning)(params.context, {
            code: "SECRETS_REF_OVERRIDES_PLAINTEXT",
            path: `${params.agentDir}.auth-profiles.${params.profileId}.key`,
            message: `auth-profiles ${params.profileId}: keyRef is set; runtime will ignore plaintext key.`,
        });
    }
    (0, runtime_shared_js_1.pushAssignment)(params.context, {
        ref: resolvedKeyRef,
        path: `${params.agentDir}.auth-profiles.${params.profileId}.key`,
        expected: "string",
        apply: (value) => {
            params.profile.key = String(value);
        },
    });
}
function collectTokenProfileAssignment(params) {
    const { explicitRef: tokenRef, inlineRef: inlineTokenRef, ref: resolvedTokenRef, } = (0, types_secrets_js_1.resolveSecretInputRef)({
        value: params.profile.token,
        refValue: params.profile.tokenRef,
        defaults: params.defaults,
    });
    if (!resolvedTokenRef) {
        return;
    }
    if (!tokenRef && inlineTokenRef) {
        params.profile.tokenRef = inlineTokenRef;
    }
    if (tokenRef && (0, shared_js_1.isNonEmptyString)(params.profile.token)) {
        (0, runtime_shared_js_1.pushWarning)(params.context, {
            code: "SECRETS_REF_OVERRIDES_PLAINTEXT",
            path: `${params.agentDir}.auth-profiles.${params.profileId}.token`,
            message: `auth-profiles ${params.profileId}: tokenRef is set; runtime will ignore plaintext token.`,
        });
    }
    (0, runtime_shared_js_1.pushAssignment)(params.context, {
        ref: resolvedTokenRef,
        path: `${params.agentDir}.auth-profiles.${params.profileId}.token`,
        expected: "string",
        apply: (value) => {
            params.profile.token = String(value);
        },
    });
}
function collectAuthStoreAssignments(params) {
    (0, policy_js_1.assertNoOAuthSecretRefPolicyViolations)({
        store: params.store,
        cfg: params.context.sourceConfig,
        context: `auth-profiles ${params.agentDir}`,
    });
    const defaults = params.context.sourceConfig.secrets?.defaults;
    for (const [profileId, profile] of Object.entries(params.store.profiles)) {
        if (profile.type === "api_key") {
            collectApiKeyProfileAssignment({
                profile: profile,
                profileId,
                agentDir: params.agentDir,
                defaults,
                context: params.context,
            });
            continue;
        }
        if (profile.type === "token") {
            collectTokenProfileAssignment({
                profile: profile,
                profileId,
                agentDir: params.agentDir,
                defaults,
                context: params.context,
            });
        }
    }
}
