"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePinnedNpmSpec = resolvePinnedNpmSpec;
exports.mapNpmResolutionMetadata = mapNpmResolutionMetadata;
exports.buildNpmInstallRecordFields = buildNpmInstallRecordFields;
exports.resolvePinnedNpmInstallRecord = resolvePinnedNpmInstallRecord;
exports.resolvePinnedNpmInstallRecordForCli = resolvePinnedNpmInstallRecordForCli;
exports.logPinnedNpmSpecMessages = logPinnedNpmSpecMessages;
const install_source_utils_js_1 = require("../infra/install-source-utils.js");
function resolvePinnedNpmSpec(params) {
    const recordSpec = params.pin && params.resolvedSpec ? params.resolvedSpec : params.rawSpec;
    if (!params.pin) {
        return { recordSpec };
    }
    if (!params.resolvedSpec) {
        return {
            recordSpec,
            pinWarning: "Could not resolve exact npm version for --pin; storing original npm spec.",
        };
    }
    return {
        recordSpec,
        pinNotice: `Pinned npm install record to ${params.resolvedSpec}.`,
    };
}
function mapNpmResolutionMetadata(resolution) {
    return (0, install_source_utils_js_1.buildNpmResolutionFields)(resolution);
}
function buildNpmInstallRecordFields(params) {
    return {
        source: "npm",
        spec: params.spec,
        installPath: params.installPath,
        version: params.version,
        ...(0, install_source_utils_js_1.buildNpmResolutionFields)(params.resolution),
    };
}
function resolvePinnedNpmInstallRecord(params) {
    const pinInfo = resolvePinnedNpmSpec({
        rawSpec: params.rawSpec,
        pin: params.pin,
        resolvedSpec: params.resolution?.resolvedSpec,
    });
    logPinnedNpmSpecMessages(pinInfo, params.log, params.warn);
    return buildNpmInstallRecordFields({
        spec: pinInfo.recordSpec,
        installPath: params.installPath,
        version: params.version,
        resolution: params.resolution,
    });
}
function resolvePinnedNpmInstallRecordForCli(rawSpec, pin, installPath, version, resolution, log, warnFormat) {
    return resolvePinnedNpmInstallRecord({
        rawSpec,
        pin,
        installPath,
        version,
        resolution,
        log,
        warn: (message) => log(warnFormat(message)),
    });
}
function logPinnedNpmSpecMessages(pinInfo, log, logWarn) {
    if (pinInfo.pinWarning) {
        logWarn(pinInfo.pinWarning);
    }
    if (pinInfo.pinNotice) {
        log(pinInfo.pinNotice);
    }
}
