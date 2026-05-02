"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.writeCaptureBlob = writeCaptureBlob;
exports.readCaptureBlobText = readCaptureBlobText;
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_zlib_1 = require("node:zlib");
function ensureDir(dir) {
    node_fs_1.default.mkdirSync(dir, { recursive: true });
}
function writeCaptureBlob(params) {
    ensureDir(params.blobDir);
    const sha256 = (0, node_crypto_1.createHash)("sha256").update(params.data).digest("hex");
    const blobId = sha256.slice(0, 24);
    const outputPath = node_path_1.default.join(params.blobDir, `${blobId}.bin.gz`);
    if (!node_fs_1.default.existsSync(outputPath)) {
        node_fs_1.default.writeFileSync(outputPath, (0, node_zlib_1.gzipSync)(params.data));
    }
    return {
        blobId,
        path: outputPath,
        encoding: "gzip",
        sizeBytes: params.data.byteLength,
        sha256,
        ...(params.contentType ? { contentType: params.contentType } : {}),
    };
}
function readCaptureBlobText(blobPath) {
    return (0, node_zlib_1.gunzipSync)(node_fs_1.default.readFileSync(blobPath)).toString("utf8");
}
