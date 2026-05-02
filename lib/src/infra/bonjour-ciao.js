"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.classifyCiaoUnhandledRejection = classifyCiaoUnhandledRejection;
exports.ignoreCiaoUnhandledRejection = ignoreCiaoUnhandledRejection;
const bonjour_errors_js_1 = require("./bonjour-errors.js");
const CIAO_CANCELLATION_MESSAGE_RE = /^CIAO (?:ANNOUNCEMENT|PROBING) CANCELLED\b/u;
const CIAO_INTERFACE_ASSERTION_MESSAGE_RE = /REACHED ILLEGAL STATE!?\s+IPV4 ADDRESS CHANGE FROM DEFINED TO UNDEFINED!?/u;
function classifyCiaoUnhandledRejection(reason) {
    const formatted = (0, bonjour_errors_js_1.formatBonjourError)(reason);
    const message = formatted.toUpperCase();
    if (CIAO_CANCELLATION_MESSAGE_RE.test(message)) {
        return { kind: "cancellation", formatted };
    }
    if (CIAO_INTERFACE_ASSERTION_MESSAGE_RE.test(message)) {
        return { kind: "interface-assertion", formatted };
    }
    return null;
}
function ignoreCiaoUnhandledRejection(reason) {
    return classifyCiaoUnhandledRejection(reason) !== null;
}
