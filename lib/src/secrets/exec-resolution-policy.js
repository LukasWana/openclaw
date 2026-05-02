"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.selectRefsForExecPolicy = selectRefsForExecPolicy;
exports.getSkippedExecRefStaticError = getSkippedExecRefStaticError;
const ref_contract_js_1 = require("./ref-contract.js");
function selectRefsForExecPolicy(params) {
    const refsToResolve = [];
    const skippedExecRefs = [];
    for (const ref of params.refs) {
        if (ref.source === "exec" && !params.allowExec) {
            skippedExecRefs.push(ref);
            continue;
        }
        refsToResolve.push(ref);
    }
    return { refsToResolve, skippedExecRefs };
}
function getSkippedExecRefStaticError(params) {
    const id = params.ref.id.trim();
    const refLabel = `${params.ref.source}:${params.ref.provider}:${id}`;
    if (!id) {
        return "Error: Secret reference id is empty.";
    }
    if (!(0, ref_contract_js_1.isValidExecSecretRefId)(id)) {
        return `Error: ${(0, ref_contract_js_1.formatExecSecretRefIdValidationMessage)()} (ref: ${refLabel}).`;
    }
    const providerConfig = params.config.secrets?.providers?.[params.ref.provider];
    if (!providerConfig) {
        return `Error: Secret provider "${params.ref.provider}" is not configured (ref: ${refLabel}).`;
    }
    if (providerConfig.source !== params.ref.source) {
        return `Error: Secret provider "${params.ref.provider}" has source "${providerConfig.source}" but ref requests "${params.ref.source}".`;
    }
    return null;
}
