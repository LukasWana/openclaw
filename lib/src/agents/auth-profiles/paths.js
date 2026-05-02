"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOAuthRefreshLockPath = exports.resolveLegacyAuthStorePath = exports.resolveAuthStorePathForDisplay = exports.resolveAuthStorePath = exports.resolveAuthStatePathForDisplay = exports.resolveAuthStatePath = void 0;
exports.ensureAuthStoreFile = ensureAuthStoreFile;
const node_fs_1 = __importDefault(require("node:fs"));
const json_file_js_1 = require("../../infra/json-file.js");
const constants_js_1 = require("./constants.js");
var path_resolve_js_1 = require("./path-resolve.js");
Object.defineProperty(exports, "resolveAuthStatePath", { enumerable: true, get: function () { return path_resolve_js_1.resolveAuthStatePath; } });
Object.defineProperty(exports, "resolveAuthStatePathForDisplay", { enumerable: true, get: function () { return path_resolve_js_1.resolveAuthStatePathForDisplay; } });
Object.defineProperty(exports, "resolveAuthStorePath", { enumerable: true, get: function () { return path_resolve_js_1.resolveAuthStorePath; } });
Object.defineProperty(exports, "resolveAuthStorePathForDisplay", { enumerable: true, get: function () { return path_resolve_js_1.resolveAuthStorePathForDisplay; } });
Object.defineProperty(exports, "resolveLegacyAuthStorePath", { enumerable: true, get: function () { return path_resolve_js_1.resolveLegacyAuthStorePath; } });
Object.defineProperty(exports, "resolveOAuthRefreshLockPath", { enumerable: true, get: function () { return path_resolve_js_1.resolveOAuthRefreshLockPath; } });
function ensureAuthStoreFile(pathname) {
    if (node_fs_1.default.existsSync(pathname)) {
        return;
    }
    const payload = {
        version: constants_js_1.AUTH_STORE_VERSION,
        profiles: {},
    };
    (0, json_file_js_1.saveJsonFile)(pathname, payload);
}
