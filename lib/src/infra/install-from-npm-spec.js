"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.installFromValidatedNpmSpecArchive = installFromValidatedNpmSpecArchive;
const npm_pack_install_js_1 = require("./npm-pack-install.js");
const npm_registry_spec_js_1 = require("./npm-registry-spec.js");
async function installFromValidatedNpmSpecArchive(params) {
    const spec = params.spec.trim();
    const specError = (0, npm_registry_spec_js_1.validateRegistryNpmSpec)(spec);
    if (specError) {
        return { ok: false, error: specError };
    }
    const flowResult = await (0, npm_pack_install_js_1.installFromNpmSpecArchiveWithInstaller)({
        tempDirPrefix: params.tempDirPrefix,
        spec,
        timeoutMs: params.timeoutMs,
        expectedIntegrity: params.expectedIntegrity,
        onIntegrityDrift: params.onIntegrityDrift,
        warn: params.warn,
        installFromArchive: params.installFromArchive,
        archiveInstallParams: params.archiveInstallParams,
    });
    return (0, npm_pack_install_js_1.finalizeNpmSpecArchiveInstall)(flowResult);
}
