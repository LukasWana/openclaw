"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isFileMissingError = isFileMissingError;
exports.statRegularFile = statRegularFile;
const promises_1 = __importDefault(require("node:fs/promises"));
function isFileMissingError(err) {
    return Boolean(err &&
        typeof err === "object" &&
        "code" in err &&
        err.code === "ENOENT");
}
async function statRegularFile(absPath) {
    let stat;
    try {
        stat = await promises_1.default.lstat(absPath);
    }
    catch (err) {
        if (isFileMissingError(err)) {
            return { missing: true };
        }
        throw err;
    }
    if (stat.isSymbolicLink() || !stat.isFile()) {
        throw new Error("path required");
    }
    return { missing: false, stat };
}
