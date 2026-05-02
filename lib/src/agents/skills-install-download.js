"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.installDownloadSpec = installDownloadSpec;
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_stream_1 = require("node:stream");
const promises_1 = require("node:stream/promises");
const archive_path_js_1 = require("../infra/archive-path.js");
const errors_js_1 = require("../infra/errors.js");
const fs_safe_js_1 = require("../infra/fs-safe.js");
const install_safe_path_js_1 = require("../infra/install-safe-path.js");
const fetch_guard_js_1 = require("../infra/net/fetch-guard.js");
const path_safety_js_1 = require("../infra/path-safety.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const skills_install_extract_js_1 = require("./skills-install-extract.js");
const skills_install_output_js_1 = require("./skills-install-output.js");
const tools_dir_js_1 = require("./skills/tools-dir.js");
function isNodeReadableStream(value) {
    return Boolean(value && typeof value.pipe === "function");
}
function resolveDownloadTargetDir(entry, spec) {
    const safeRoot = (0, tools_dir_js_1.resolveSkillToolsRootDir)(entry);
    const raw = spec.targetDir?.trim();
    if (!raw) {
        return safeRoot;
    }
    // Treat non-absolute paths as relative to the per-skill tools root.
    const resolved = raw.startsWith("~") || node_path_1.default.isAbsolute(raw) || (0, archive_path_js_1.isWindowsDrivePath)(raw)
        ? (0, utils_js_1.resolveUserPath)(raw)
        : node_path_1.default.resolve(safeRoot, raw);
    if (!(0, path_safety_js_1.isWithinDir)(safeRoot, resolved)) {
        throw new Error(`Refusing to install outside the skill tools directory. targetDir="${raw}" resolves to "${resolved}". Allowed root: "${safeRoot}".`);
    }
    return resolved;
}
function resolveArchiveType(spec, filename) {
    const explicit = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(spec.archive);
    if (explicit) {
        return explicit;
    }
    const lower = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(filename);
    if (!lower) {
        return undefined;
    }
    if (lower.endsWith(".tar.gz") || lower.endsWith(".tgz")) {
        return "tar.gz";
    }
    if (lower.endsWith(".tar.bz2") || lower.endsWith(".tbz2")) {
        return "tar.bz2";
    }
    if (lower.endsWith(".zip")) {
        return "zip";
    }
    return undefined;
}
async function downloadFile(params) {
    const destPath = node_path_1.default.resolve(params.rootDir, params.relativePath);
    const stagingDir = node_path_1.default.join(params.rootDir, ".openclaw-download-staging");
    await (0, utils_js_1.ensureDir)(stagingDir);
    await (0, install_safe_path_js_1.assertCanonicalPathWithinBase)({
        baseDir: params.rootDir,
        candidatePath: stagingDir,
        boundaryLabel: "skill tools directory",
    });
    const tempPath = node_path_1.default.join(stagingDir, `${(0, node_crypto_1.randomUUID)()}.tmp`);
    const { response, release } = await (0, fetch_guard_js_1.fetchWithSsrFGuard)({
        url: params.url,
        timeoutMs: Math.max(1000, params.timeoutMs),
    });
    try {
        if (!response.ok || !response.body) {
            throw new Error(`Download failed (${response.status} ${response.statusText})`);
        }
        const file = node_fs_1.default.createWriteStream(tempPath);
        const body = response.body;
        const readable = isNodeReadableStream(body)
            ? body
            : node_stream_1.Readable.fromWeb(body);
        await (0, promises_1.pipeline)(readable, file);
        await (0, fs_safe_js_1.writeFileFromPathWithinRoot)({
            rootDir: params.rootDir,
            relativePath: params.relativePath,
            sourcePath: tempPath,
        });
        const stat = await node_fs_1.default.promises.stat(destPath);
        return { bytes: stat.size };
    }
    finally {
        await node_fs_1.default.promises.rm(tempPath, { force: true }).catch(() => undefined);
        await release();
    }
}
async function installDownloadSpec(params) {
    const { entry, spec, timeoutMs } = params;
    const safeRoot = (0, tools_dir_js_1.resolveSkillToolsRootDir)(entry);
    const url = spec.url?.trim();
    if (!url) {
        return {
            ok: false,
            message: "missing download url",
            stdout: "",
            stderr: "",
            code: null,
        };
    }
    let filename = "";
    try {
        const parsed = new URL(url);
        filename = node_path_1.default.basename(parsed.pathname);
    }
    catch {
        filename = node_path_1.default.basename(url);
    }
    if (!filename) {
        filename = "download";
    }
    let canonicalSafeRoot = "";
    let targetDir = "";
    try {
        await (0, utils_js_1.ensureDir)(safeRoot);
        await (0, install_safe_path_js_1.assertCanonicalPathWithinBase)({
            baseDir: safeRoot,
            candidatePath: safeRoot,
            boundaryLabel: "skill tools directory",
        });
        canonicalSafeRoot = await node_fs_1.default.promises.realpath(safeRoot);
        const requestedTargetDir = resolveDownloadTargetDir(entry, spec);
        await (0, utils_js_1.ensureDir)(requestedTargetDir);
        await (0, install_safe_path_js_1.assertCanonicalPathWithinBase)({
            baseDir: safeRoot,
            candidatePath: requestedTargetDir,
            boundaryLabel: "skill tools directory",
        });
        const targetRelativePath = node_path_1.default.relative(safeRoot, requestedTargetDir);
        targetDir = node_path_1.default.join(canonicalSafeRoot, targetRelativePath);
    }
    catch (err) {
        const message = (0, errors_js_1.formatErrorMessage)(err);
        return { ok: false, message, stdout: "", stderr: message, code: null };
    }
    const archivePath = node_path_1.default.join(targetDir, filename);
    const archiveRelativePath = node_path_1.default.relative(canonicalSafeRoot, archivePath);
    if (!archiveRelativePath ||
        archiveRelativePath === ".." ||
        archiveRelativePath.startsWith(`..${node_path_1.default.sep}`) ||
        node_path_1.default.isAbsolute(archiveRelativePath)) {
        return {
            ok: false,
            message: "invalid download archive path",
            stdout: "",
            stderr: "invalid download archive path",
            code: null,
        };
    }
    let downloaded = 0;
    try {
        const result = await downloadFile({
            url,
            rootDir: canonicalSafeRoot,
            relativePath: archiveRelativePath,
            timeoutMs,
        });
        downloaded = result.bytes;
    }
    catch (err) {
        const message = (0, errors_js_1.formatErrorMessage)(err);
        return { ok: false, message, stdout: "", stderr: message, code: null };
    }
    const archiveType = resolveArchiveType(spec, filename);
    const shouldExtract = spec.extract ?? Boolean(archiveType);
    if (!shouldExtract) {
        return {
            ok: true,
            message: `Downloaded to ${archivePath}`,
            stdout: `downloaded=${downloaded}`,
            stderr: "",
            code: 0,
        };
    }
    if (!archiveType) {
        return {
            ok: false,
            message: "extract requested but archive type could not be detected",
            stdout: "",
            stderr: "",
            code: null,
        };
    }
    try {
        await (0, install_safe_path_js_1.assertCanonicalPathWithinBase)({
            baseDir: canonicalSafeRoot,
            candidatePath: targetDir,
            boundaryLabel: "skill tools directory",
        });
    }
    catch (err) {
        const message = (0, errors_js_1.formatErrorMessage)(err);
        return { ok: false, message, stdout: "", stderr: message, code: null };
    }
    const extractResult = await (0, skills_install_extract_js_1.extractArchive)({
        archivePath,
        archiveType,
        targetDir,
        stripComponents: spec.stripComponents,
        timeoutMs,
    });
    const success = extractResult.code === 0;
    return {
        ok: success,
        message: success
            ? `Downloaded and extracted to ${targetDir}`
            : (0, skills_install_output_js_1.formatInstallFailureMessage)(extractResult),
        stdout: extractResult.stdout.trim(),
        stderr: extractResult.stderr.trim(),
        code: extractResult.code,
    };
}
