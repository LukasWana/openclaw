"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_SECRET_FILE_BYTES = void 0;
exports.readSecretFromFile = readSecretFromFile;
const secret_file_js_1 = require("../infra/secret-file.js");
exports.MAX_SECRET_FILE_BYTES = secret_file_js_1.DEFAULT_SECRET_FILE_MAX_BYTES;
function readSecretFromFile(filePath, label) {
    return (0, secret_file_js_1.readSecretFileSync)(filePath, label, {
        maxBytes: exports.MAX_SECRET_FILE_BYTES,
        rejectSymlink: true,
    });
}
