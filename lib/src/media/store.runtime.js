"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readLocalFileSafely = void 0;
exports.isSafeOpenError = isSafeOpenError;
const fs_safe_js_1 = require("../infra/fs-safe.js");
exports.readLocalFileSafely = fs_safe_js_1.readLocalFileSafely;
function isSafeOpenError(error) {
    return error instanceof fs_safe_js_1.SafeOpenError;
}
