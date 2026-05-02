"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.expectedIntegrityForUpdate = expectedIntegrityForUpdate;
exports.readInstalledPackageVersion = readInstalledPackageVersion;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const boundary_file_read_js_1 = require("./boundary-file-read.js");
function expectedIntegrityForUpdate(spec, integrity) {
    if (!integrity || !spec) {
        return undefined;
    }
    const value = spec.trim();
    if (!value) {
        return undefined;
    }
    const at = value.lastIndexOf("@");
    if (at <= 0 || at >= value.length - 1) {
        return undefined;
    }
    const version = value.slice(at + 1).trim();
    if (!/^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version)) {
        return undefined;
    }
    return integrity;
}
async function readInstalledPackageVersion(dir) {
    const manifestPath = node_path_1.default.join(dir, "package.json");
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath: manifestPath,
        rootPath: dir,
        boundaryLabel: "installed package directory",
    });
    if (!opened.ok) {
        return undefined;
    }
    try {
        const raw = node_fs_1.default.readFileSync(opened.fd, "utf-8");
        const parsed = JSON.parse(raw);
        return typeof parsed.version === "string" ? parsed.version : undefined;
    }
    catch {
        return undefined;
    }
    finally {
        node_fs_1.default.closeSync(opened.fd);
    }
}
