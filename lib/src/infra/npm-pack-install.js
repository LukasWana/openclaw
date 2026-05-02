"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.installFromNpmSpecArchiveWithInstaller = installFromNpmSpecArchiveWithInstaller;
exports.finalizeNpmSpecArchiveInstall = finalizeNpmSpecArchiveInstall;
exports.installFromNpmSpecArchive = installFromNpmSpecArchive;
const install_source_utils_js_1 = require("./install-source-utils.js");
const npm_integrity_js_1 = require("./npm-integrity.js");
const npm_registry_spec_js_1 = require("./npm-registry-spec.js");
async function installFromNpmSpecArchiveWithInstaller(params) {
    return await installFromNpmSpecArchive({
        tempDirPrefix: params.tempDirPrefix,
        spec: params.spec,
        timeoutMs: params.timeoutMs,
        expectedIntegrity: params.expectedIntegrity,
        onIntegrityDrift: params.onIntegrityDrift,
        warn: params.warn,
        installFromArchive: async ({ archivePath }) => await params.installFromArchive({
            archivePath,
            ...params.archiveInstallParams,
        }),
    });
}
function isSuccessfulInstallResult(result) {
    return result.ok;
}
function finalizeNpmSpecArchiveInstall(flowResult) {
    if (!flowResult.ok) {
        return flowResult;
    }
    const installResult = flowResult.installResult;
    if (!isSuccessfulInstallResult(installResult)) {
        return installResult;
    }
    const finalized = {
        ...installResult,
        npmResolution: flowResult.npmResolution,
        ...(flowResult.integrityDrift ? { integrityDrift: flowResult.integrityDrift } : {}),
    };
    return finalized;
}
async function installFromNpmSpecArchive(params) {
    return await (0, install_source_utils_js_1.withTempDir)(params.tempDirPrefix, async (tmpDir) => {
        const parsedSpec = (0, npm_registry_spec_js_1.parseRegistryNpmSpec)(params.spec);
        if (!parsedSpec) {
            return {
                ok: false,
                error: "unsupported npm spec",
            };
        }
        const packedResult = await (0, install_source_utils_js_1.packNpmSpecToArchive)({
            spec: params.spec,
            timeoutMs: params.timeoutMs,
            cwd: tmpDir,
        });
        if (!packedResult.ok) {
            return packedResult;
        }
        const npmResolution = {
            ...packedResult.metadata,
            resolvedAt: new Date().toISOString(),
        };
        if (npmResolution.version &&
            !(0, npm_registry_spec_js_1.isPrereleaseResolutionAllowed)({
                spec: parsedSpec,
                resolvedVersion: npmResolution.version,
            })) {
            return {
                ok: false,
                error: (0, npm_registry_spec_js_1.formatPrereleaseResolutionError)({
                    spec: parsedSpec,
                    resolvedVersion: npmResolution.version,
                }),
            };
        }
        const driftResult = await (0, npm_integrity_js_1.resolveNpmIntegrityDriftWithDefaultMessage)({
            spec: params.spec,
            expectedIntegrity: params.expectedIntegrity,
            resolution: npmResolution,
            onIntegrityDrift: params.onIntegrityDrift,
            warn: params.warn,
        });
        if (driftResult.error) {
            return {
                ok: false,
                error: driftResult.error,
            };
        }
        const installResult = await params.installFromArchive({
            archivePath: packedResult.archivePath,
        });
        return {
            ok: true,
            installResult,
            npmResolution,
            integrityDrift: driftResult.integrityDrift,
        };
    });
}
