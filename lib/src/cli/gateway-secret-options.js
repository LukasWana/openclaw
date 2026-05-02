"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveGatewaySecretOption = resolveGatewaySecretOption;
exports.warnGatewaySecretCliFlag = warnGatewaySecretCliFlag;
exports.resolveGatewayAuthOptions = resolveGatewayAuthOptions;
const secret_file_js_1 = require("../acp/secret-file.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function resolveGatewaySecretOption(params) {
    const direct = (0, string_coerce_js_1.normalizeOptionalString)(params.direct);
    const file = (0, string_coerce_js_1.normalizeOptionalString)(params.file);
    if (direct && file) {
        throw new Error(`Use either ${params.directFlag} or ${params.fileFlag} for ${params.label}.`);
    }
    if (file) {
        return (0, secret_file_js_1.readSecretFromFile)(file, params.label);
    }
    return direct || undefined;
}
function warnGatewaySecretCliFlag(flag) {
    runtime_js_1.defaultRuntime.error(`Warning: ${flag} can be exposed via process listings. Prefer ${flag}-file or environment variables.`);
}
function resolveGatewayAuthOptions(opts) {
    const gatewayToken = resolveGatewaySecretOption({
        direct: opts.token,
        file: opts.tokenFile,
        directFlag: "--token",
        fileFlag: "--token-file",
        label: "Gateway token",
    });
    const gatewayPassword = resolveGatewaySecretOption({
        direct: opts.password,
        file: opts.passwordFile,
        directFlag: "--password",
        fileFlag: "--password-file",
        label: "Gateway password",
    });
    if (opts.token) {
        warnGatewaySecretCliFlag("--token");
    }
    if (opts.password) {
        warnGatewaySecretCliFlag("--password");
    }
    return { gatewayToken, gatewayPassword };
}
