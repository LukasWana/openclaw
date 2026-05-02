"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureDebugProxyCa = ensureDebugProxyCa;
const node_child_process_1 = require("node:child_process");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_util_1 = require("node:util");
const resolve_system_bin_js_1 = require("../infra/resolve-system-bin.js");
const execFileAsync = (0, node_util_1.promisify)(node_child_process_1.execFile);
async function ensureDebugProxyCa(certDir) {
    node_fs_1.default.mkdirSync(certDir, { recursive: true });
    const certPath = node_path_1.default.join(certDir, "root-ca.pem");
    const keyPath = node_path_1.default.join(certDir, "root-ca-key.pem");
    if (node_fs_1.default.existsSync(certPath) && node_fs_1.default.existsSync(keyPath)) {
        return { certPath, keyPath };
    }
    const openssl = (0, resolve_system_bin_js_1.resolveSystemBin)("openssl");
    if (!openssl) {
        throw new Error("openssl is required to generate debug proxy certificates");
    }
    await execFileAsync(openssl, [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-sha256",
        "-days",
        "7",
        "-nodes",
        "-keyout",
        keyPath,
        "-out",
        certPath,
        "-subj",
        "/CN=OpenClaw Debug Proxy",
    ]);
    return { certPath, keyPath };
}
