"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveExistingInstallPath = resolveExistingInstallPath;
exports.withExtractedArchiveRoot = withExtractedArchiveRoot;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const utils_js_1 = require("../utils.js");
const archive_js_1 = require("./archive.js");
const install_source_utils_js_1 = require("./install-source-utils.js");
async function resolveExistingInstallPath(inputPath) {
    const resolvedPath = (0, utils_js_1.resolveUserPath)(inputPath);
    if (!(await (0, archive_js_1.fileExists)(resolvedPath))) {
        return { ok: false, error: `path not found: ${resolvedPath}` };
    }
    const stat = await promises_1.default.stat(resolvedPath);
    return { ok: true, resolvedPath, stat };
}
async function withExtractedArchiveRoot(params) {
    return await (0, install_source_utils_js_1.withTempDir)(params.tempDirPrefix, async (tmpDir) => {
        const extractDir = node_path_1.default.join(tmpDir, "extract");
        await promises_1.default.mkdir(extractDir, { recursive: true });
        params.logger?.info?.(`Extracting ${params.archivePath}…`);
        try {
            await (0, archive_js_1.extractArchive)({
                archivePath: params.archivePath,
                destDir: extractDir,
                timeoutMs: params.timeoutMs,
                logger: params.logger,
            });
        }
        catch (err) {
            return { ok: false, error: `failed to extract archive: ${String(err)}` };
        }
        let rootDir = "";
        try {
            rootDir = await (0, archive_js_1.resolvePackedRootDir)(extractDir, {
                rootMarkers: params.rootMarkers,
            });
        }
        catch (err) {
            return { ok: false, error: String(err) };
        }
        return await params.onExtracted(rootDir);
    });
}
