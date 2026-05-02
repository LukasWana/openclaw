"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MIN_HOST_VERSION_FORMAT = void 0;
exports.parseMinHostVersionRequirement = parseMinHostVersionRequirement;
exports.validateMinHostVersion = validateMinHostVersion;
exports.checkMinHostVersion = checkMinHostVersion;
const runtime_guard_js_1 = require("../infra/runtime-guard.js");
exports.MIN_HOST_VERSION_FORMAT = 'openclaw.install.minHostVersion must use a semver floor in the form ">=x.y.z"';
const MIN_HOST_VERSION_RE = /^>=(\d+)\.(\d+)\.(\d+)$/;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function parseMinHostVersionRequirement(raw) {
    if (typeof raw !== "string") {
        return null;
    }
    const trimmed = raw.trim();
    if (!trimmed) {
        return null;
    }
    const match = trimmed.match(MIN_HOST_VERSION_RE);
    if (!match) {
        return null;
    }
    const minimumLabel = `${match[1]}.${match[2]}.${match[3]}`;
    if (!(0, runtime_guard_js_1.parseSemver)(minimumLabel)) {
        return null;
    }
    return {
        raw: trimmed,
        minimumLabel,
    };
}
function validateMinHostVersion(raw) {
    if (raw === undefined) {
        return null;
    }
    return parseMinHostVersionRequirement(raw) ? null : exports.MIN_HOST_VERSION_FORMAT;
}
function checkMinHostVersion(params) {
    if (params.minHostVersion === undefined) {
        return { ok: true, requirement: null };
    }
    const requirement = parseMinHostVersionRequirement(params.minHostVersion);
    if (!requirement) {
        return { ok: false, kind: "invalid", error: exports.MIN_HOST_VERSION_FORMAT };
    }
    const currentVersion = (0, string_coerce_js_1.normalizeOptionalString)(params.currentVersion) || "unknown";
    const currentSemver = (0, runtime_guard_js_1.parseSemver)(currentVersion);
    if (!currentSemver) {
        return {
            ok: false,
            kind: "unknown_host_version",
            requirement,
        };
    }
    const minimumSemver = (0, runtime_guard_js_1.parseSemver)(requirement.minimumLabel);
    if (!(0, runtime_guard_js_1.isAtLeast)(currentSemver, minimumSemver)) {
        return {
            ok: false,
            kind: "incompatible",
            requirement,
            currentVersion,
        };
    }
    return { ok: true, requirement };
}
