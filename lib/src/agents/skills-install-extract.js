"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractArchive = extractArchive;
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const archive_js_1 = require("../infra/archive.js");
const errors_js_1 = require("../infra/errors.js");
const exec_js_1 = require("../process/exec.js");
const skills_install_tar_verbose_js_1 = require("./skills-install-tar-verbose.js");
const skills_js_1 = require("./skills.js");
async function hashFileSha256(filePath) {
    const hash = (0, node_crypto_1.createHash)("sha256");
    const stream = node_fs_1.default.createReadStream(filePath);
    return await new Promise((resolve, reject) => {
        stream.on("data", (chunk) => {
            hash.update(chunk);
        });
        stream.on("error", reject);
        stream.on("end", () => {
            resolve(hash.digest("hex"));
        });
    });
}
function commandFailureResult(result, fallbackStderr) {
    return {
        stdout: result.stdout,
        stderr: result.stderr || fallbackStderr,
        code: result.code,
    };
}
function buildTarExtractArgv(params) {
    const argv = ["tar", "xf", params.archivePath, "-C", params.targetDir];
    if (params.stripComponents > 0) {
        argv.push("--strip-components", String(params.stripComponents));
    }
    return argv;
}
async function readTarPreflight(params) {
    const listResult = await (0, exec_js_1.runCommandWithTimeout)(["tar", "tf", params.archivePath], {
        timeoutMs: params.timeoutMs,
    });
    if (listResult.code !== 0) {
        return commandFailureResult(listResult, "tar list failed");
    }
    const entries = listResult.stdout
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
    const verboseResult = await (0, exec_js_1.runCommandWithTimeout)(["tar", "tvf", params.archivePath], {
        timeoutMs: params.timeoutMs,
    });
    if (verboseResult.code !== 0) {
        return commandFailureResult(verboseResult, "tar verbose list failed");
    }
    const metadata = (0, skills_install_tar_verbose_js_1.parseTarVerboseMetadata)(verboseResult.stdout);
    if (metadata.length !== entries.length) {
        return {
            stdout: verboseResult.stdout,
            stderr: `tar verbose/list entry count mismatch (${metadata.length} vs ${entries.length})`,
            code: 1,
        };
    }
    return { entries, metadata };
}
function isArchiveExtractFailure(value) {
    return "code" in value;
}
async function verifyArchiveHashStable(params) {
    const postPreflightHash = await hashFileSha256(params.archivePath);
    if (postPreflightHash === params.expectedHash) {
        return null;
    }
    return {
        stdout: "",
        stderr: "tar archive changed during safety preflight; refusing to extract",
        code: 1,
    };
}
async function extractTarBz2WithStaging(params) {
    return await (0, archive_js_1.withStagedArchiveDestination)({
        destinationRealDir: params.destinationRealDir,
        run: async (stagingDir) => {
            const extractResult = await (0, exec_js_1.runCommandWithTimeout)(buildTarExtractArgv({
                archivePath: params.archivePath,
                targetDir: stagingDir,
                stripComponents: params.stripComponents,
            }), { timeoutMs: params.timeoutMs });
            if (extractResult.code !== 0) {
                return extractResult;
            }
            await (0, archive_js_1.mergeExtractedTreeIntoDestination)({
                sourceDir: stagingDir,
                destinationDir: params.destinationRealDir,
                destinationRealDir: params.destinationRealDir,
            });
            return extractResult;
        },
    });
}
async function extractArchive(params) {
    const { archivePath, archiveType, targetDir, stripComponents, timeoutMs } = params;
    const strip = typeof stripComponents === "number" && Number.isFinite(stripComponents)
        ? Math.max(0, Math.floor(stripComponents))
        : 0;
    try {
        if (archiveType === "zip") {
            await (0, archive_js_1.extractArchive)({
                archivePath,
                destDir: targetDir,
                timeoutMs,
                kind: "zip",
                stripComponents: strip,
            });
            return { stdout: "", stderr: "", code: 0 };
        }
        if (archiveType === "tar.gz") {
            await (0, archive_js_1.extractArchive)({
                archivePath,
                destDir: targetDir,
                timeoutMs,
                kind: "tar",
                stripComponents: strip,
                tarGzip: true,
            });
            return { stdout: "", stderr: "", code: 0 };
        }
        if (archiveType === "tar.bz2") {
            if (!(0, skills_js_1.hasBinary)("tar")) {
                return { stdout: "", stderr: "tar not found on PATH", code: null };
            }
            const destinationRealDir = await (0, archive_js_1.prepareArchiveDestinationDir)(targetDir);
            const preflightHash = await hashFileSha256(archivePath);
            // Preflight list to prevent zip-slip style traversal before extraction.
            const preflight = await readTarPreflight({ archivePath, timeoutMs });
            if (isArchiveExtractFailure(preflight)) {
                return preflight;
            }
            const checkTarEntrySafety = (0, archive_js_1.createTarEntryPreflightChecker)({
                rootDir: destinationRealDir,
                stripComponents: strip,
                escapeLabel: "targetDir",
            });
            for (let i = 0; i < preflight.entries.length; i += 1) {
                const entryPath = preflight.entries[i];
                const entryMeta = preflight.metadata[i];
                if (!entryPath || !entryMeta) {
                    return {
                        stdout: "",
                        stderr: "tar metadata parse failure",
                        code: 1,
                    };
                }
                checkTarEntrySafety({
                    path: entryPath,
                    type: entryMeta.type,
                    size: entryMeta.size,
                });
            }
            const hashFailure = await verifyArchiveHashStable({
                archivePath,
                expectedHash: preflightHash,
            });
            if (hashFailure) {
                return hashFailure;
            }
            return await extractTarBz2WithStaging({
                archivePath,
                destinationRealDir,
                stripComponents: strip,
                timeoutMs,
            });
        }
        return { stdout: "", stderr: `unsupported archive type: ${archiveType}`, code: null };
    }
    catch (err) {
        const message = (0, errors_js_1.formatErrorMessage)(err);
        return { stdout: "", stderr: message, code: 1 };
    }
}
