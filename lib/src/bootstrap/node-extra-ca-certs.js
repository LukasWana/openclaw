"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LINUX_CA_BUNDLE_PATHS = void 0;
exports.resolveLinuxSystemCaBundle = resolveLinuxSystemCaBundle;
exports.isNodeVersionManagerRuntime = isNodeVersionManagerRuntime;
exports.resolveAutoNodeExtraCaCerts = resolveAutoNodeExtraCaCerts;
const node_fs_1 = __importDefault(require("node:fs"));
exports.LINUX_CA_BUNDLE_PATHS = [
    "/etc/ssl/certs/ca-certificates.crt",
    "/etc/pki/tls/certs/ca-bundle.crt",
    "/etc/ssl/ca-bundle.pem",
];
function resolveLinuxSystemCaBundle(params = {}) {
    const platform = params.platform ?? process.platform;
    if (platform !== "linux") {
        return undefined;
    }
    const accessSync = params.accessSync ?? node_fs_1.default.accessSync.bind(node_fs_1.default);
    for (const candidate of exports.LINUX_CA_BUNDLE_PATHS) {
        try {
            accessSync(candidate, node_fs_1.default.constants.R_OK);
            return candidate;
        }
        catch {
            continue;
        }
    }
    return undefined;
}
function isNodeVersionManagerRuntime(env = process.env, execPath = process.execPath) {
    if (env.NVM_DIR?.trim()) {
        return true;
    }
    return execPath.includes("/.nvm/");
}
function resolveAutoNodeExtraCaCerts(params = {}) {
    const env = params.env ?? process.env;
    if (env.NODE_EXTRA_CA_CERTS?.trim()) {
        return undefined;
    }
    const platform = params.platform ?? process.platform;
    const execPath = params.execPath ?? process.execPath;
    if (platform !== "linux" || !isNodeVersionManagerRuntime(env, execPath)) {
        return undefined;
    }
    return resolveLinuxSystemCaBundle({
        platform,
        accessSync: params.accessSync,
    });
}
