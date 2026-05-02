"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCanonicalInstallTarget = resolveCanonicalInstallTarget;
exports.ensureInstallTargetAvailable = ensureInstallTargetAvailable;
const promises_1 = __importDefault(require("node:fs/promises"));
const archive_js_1 = require("./archive.js");
const errors_js_1 = require("./errors.js");
const install_safe_path_js_1 = require("./install-safe-path.js");
async function resolveCanonicalInstallTarget(params) {
    await promises_1.default.mkdir(params.baseDir, { recursive: true });
    const targetDirResult = (0, install_safe_path_js_1.resolveSafeInstallDir)({
        baseDir: params.baseDir,
        id: params.id,
        invalidNameMessage: params.invalidNameMessage,
        nameEncoder: params.nameEncoder,
    });
    if (!targetDirResult.ok) {
        return { ok: false, error: targetDirResult.error };
    }
    try {
        await (0, install_safe_path_js_1.assertCanonicalPathWithinBase)({
            baseDir: params.baseDir,
            candidatePath: targetDirResult.path,
            boundaryLabel: params.boundaryLabel,
        });
    }
    catch (err) {
        return { ok: false, error: (0, errors_js_1.formatErrorMessage)(err) };
    }
    return { ok: true, targetDir: targetDirResult.path };
}
async function ensureInstallTargetAvailable(params) {
    if (params.mode === "install" && (await (0, archive_js_1.fileExists)(params.targetDir))) {
        return { ok: false, error: params.alreadyExistsError };
    }
    return { ok: true };
}
