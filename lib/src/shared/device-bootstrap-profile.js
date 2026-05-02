"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PAIRING_SETUP_BOOTSTRAP_PROFILE = exports.BOOTSTRAP_HANDOFF_OPERATOR_SCOPES = void 0;
exports.resolveBootstrapProfileScopesForRole = resolveBootstrapProfileScopesForRole;
exports.normalizeDeviceBootstrapProfile = normalizeDeviceBootstrapProfile;
const device_auth_js_1 = require("./device-auth.js");
exports.BOOTSTRAP_HANDOFF_OPERATOR_SCOPES = [
    "operator.approvals",
    "operator.read",
    "operator.talk.secrets",
    "operator.write",
];
const BOOTSTRAP_HANDOFF_OPERATOR_SCOPE_SET = new Set(exports.BOOTSTRAP_HANDOFF_OPERATOR_SCOPES);
exports.PAIRING_SETUP_BOOTSTRAP_PROFILE = {
    roles: ["node", "operator"],
    scopes: [...exports.BOOTSTRAP_HANDOFF_OPERATOR_SCOPES],
};
function resolveBootstrapProfileScopesForRole(role, scopes) {
    const normalizedRole = (0, device_auth_js_1.normalizeDeviceAuthRole)(role);
    const normalizedScopes = (0, device_auth_js_1.normalizeDeviceAuthScopes)(Array.from(scopes));
    if (normalizedRole === "operator") {
        return normalizedScopes.filter((scope) => BOOTSTRAP_HANDOFF_OPERATOR_SCOPE_SET.has(scope));
    }
    return [];
}
function normalizeBootstrapRoles(roles) {
    if (!Array.isArray(roles)) {
        return [];
    }
    const out = new Set();
    for (const role of roles) {
        const normalized = (0, device_auth_js_1.normalizeDeviceAuthRole)(role);
        if (normalized) {
            out.add(normalized);
        }
    }
    return [...out].toSorted();
}
function normalizeDeviceBootstrapProfile(input) {
    return {
        roles: normalizeBootstrapRoles(input?.roles),
        scopes: (0, device_auth_js_1.normalizeDeviceAuthScopes)(input?.scopes ? [...input.scopes] : []),
    };
}
