"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createResolverContext = createResolverContext;
exports.pushAssignment = pushAssignment;
exports.pushWarning = pushWarning;
exports.pushInactiveSurfaceWarning = pushInactiveSurfaceWarning;
exports.collectSecretInputAssignment = collectSecretInputAssignment;
exports.applyResolvedAssignments = applyResolvedAssignments;
exports.hasOwnProperty = hasOwnProperty;
exports.isEnabledFlag = isEnabledFlag;
exports.isChannelAccountEffectivelyEnabled = isChannelAccountEffectivelyEnabled;
const types_secrets_js_1 = require("../config/types.secrets.js");
const ref_contract_js_1 = require("./ref-contract.js");
const secret_value_js_1 = require("./secret-value.js");
const shared_js_1 = require("./shared.js");
function createResolverContext(params) {
    return {
        sourceConfig: params.sourceConfig,
        env: params.env,
        cache: {},
        warnings: [],
        warningKeys: new Set(),
        assignments: [],
    };
}
function pushAssignment(context, assignment) {
    context.assignments.push(assignment);
}
function pushWarning(context, warning) {
    const warningKey = `${warning.code}:${warning.path}:${warning.message}`;
    if (context.warningKeys.has(warningKey)) {
        return;
    }
    context.warningKeys.add(warningKey);
    context.warnings.push(warning);
}
function pushInactiveSurfaceWarning(params) {
    pushWarning(params.context, {
        code: "SECRETS_REF_IGNORED_INACTIVE_SURFACE",
        path: params.path,
        message: params.details && params.details.trim().length > 0
            ? `${params.path}: ${params.details}`
            : `${params.path}: secret ref is configured on an inactive surface; skipping resolution until it becomes active.`,
    });
}
function collectSecretInputAssignment(params) {
    const ref = (0, types_secrets_js_1.coerceSecretRef)(params.value, params.defaults);
    if (!ref) {
        return;
    }
    if (params.active === false) {
        pushInactiveSurfaceWarning({
            context: params.context,
            path: params.path,
            details: params.inactiveReason,
        });
        return;
    }
    pushAssignment(params.context, {
        ref,
        path: params.path,
        expected: params.expected,
        apply: params.apply,
    });
}
function applyResolvedAssignments(params) {
    for (const assignment of params.assignments) {
        const key = (0, ref_contract_js_1.secretRefKey)(assignment.ref);
        if (!params.resolved.has(key)) {
            throw new Error(`Secret reference "${key}" resolved to no value.`);
        }
        const value = params.resolved.get(key);
        (0, secret_value_js_1.assertExpectedResolvedSecretValue)({
            value,
            expected: assignment.expected,
            errorMessage: assignment.expected === "string"
                ? `${assignment.path} resolved to a non-string or empty value.`
                : `${assignment.path} resolved to an unsupported value type.`,
        });
        assignment.apply(value);
    }
}
function hasOwnProperty(record, key) {
    return Object.prototype.hasOwnProperty.call(record, key);
}
function isEnabledFlag(value) {
    if (!(0, shared_js_1.isRecord)(value)) {
        return true;
    }
    return value.enabled !== false;
}
function isChannelAccountEffectivelyEnabled(channel, account) {
    return isEnabledFlag(channel) && isEnabledFlag(account);
}
