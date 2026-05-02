"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadGatewayTlsRuntime = loadGatewayTlsRuntime;
const node_child_process_1 = require("node:child_process");
const node_crypto_1 = require("node:crypto");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const node_util_1 = require("node:util");
const utils_js_1 = require("../../utils.js");
const resolve_system_bin_js_1 = require("../resolve-system-bin.js");
const fingerprint_js_1 = require("./fingerprint.js");
const execFileAsync = (0, node_util_1.promisify)(node_child_process_1.execFile);
async function fileExists(filePath) {
    try {
        await promises_1.default.access(filePath);
        return true;
    }
    catch {
        return false;
    }
}
async function generateSelfSignedCert(params) {
    const certDir = node_path_1.default.dirname(params.certPath);
    const keyDir = node_path_1.default.dirname(params.keyPath);
    await (0, utils_js_1.ensureDir)(certDir);
    if (keyDir !== certDir) {
        await (0, utils_js_1.ensureDir)(keyDir);
    }
    const opensslBin = (0, resolve_system_bin_js_1.resolveSystemBin)("openssl");
    if (!opensslBin) {
        throw new Error("openssl not found in trusted system directories. Install it in an OS-managed location.");
    }
    await execFileAsync(opensslBin, [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-sha256",
        "-days",
        "3650",
        "-nodes",
        "-keyout",
        params.keyPath,
        "-out",
        params.certPath,
        "-subj",
        "/CN=openclaw-gateway",
    ]);
    await promises_1.default.chmod(params.keyPath, 0o600).catch(() => { });
    await promises_1.default.chmod(params.certPath, 0o600).catch(() => { });
    params.log?.info?.(`gateway tls: generated self-signed cert at ${(0, utils_js_1.shortenHomeInString)(params.certPath)}`);
}
async function loadGatewayTlsRuntime(cfg, log) {
    if (!cfg || cfg.enabled !== true) {
        return { enabled: false, required: false };
    }
    const autoGenerate = cfg.autoGenerate !== false;
    const baseDir = node_path_1.default.join(utils_js_1.CONFIG_DIR, "gateway", "tls");
    const certPath = (0, utils_js_1.resolveUserPath)(cfg.certPath ?? node_path_1.default.join(baseDir, "gateway-cert.pem"));
    const keyPath = (0, utils_js_1.resolveUserPath)(cfg.keyPath ?? node_path_1.default.join(baseDir, "gateway-key.pem"));
    const caPath = cfg.caPath ? (0, utils_js_1.resolveUserPath)(cfg.caPath) : undefined;
    const hasCert = await fileExists(certPath);
    const hasKey = await fileExists(keyPath);
    if (!hasCert && !hasKey && autoGenerate) {
        try {
            await generateSelfSignedCert({ certPath, keyPath, log });
        }
        catch (err) {
            return {
                enabled: false,
                required: true,
                certPath,
                keyPath,
                error: `gateway tls: failed to generate cert (${String(err)})`,
            };
        }
    }
    if (!(await fileExists(certPath)) || !(await fileExists(keyPath))) {
        return {
            enabled: false,
            required: true,
            certPath,
            keyPath,
            error: "gateway tls: cert/key missing",
        };
    }
    try {
        const cert = await promises_1.default.readFile(certPath, "utf8");
        const key = await promises_1.default.readFile(keyPath, "utf8");
        const ca = caPath ? await promises_1.default.readFile(caPath, "utf8") : undefined;
        const x509 = new node_crypto_1.X509Certificate(cert);
        const fingerprintSha256 = (0, fingerprint_js_1.normalizeFingerprint)(x509.fingerprint256 ?? "");
        if (!fingerprintSha256) {
            return {
                enabled: false,
                required: true,
                certPath,
                keyPath,
                caPath,
                error: "gateway tls: unable to compute certificate fingerprint",
            };
        }
        return {
            enabled: true,
            required: true,
            certPath,
            keyPath,
            caPath,
            fingerprintSha256,
            tlsOptions: {
                cert,
                key,
                ca,
                minVersion: "TLSv1.3",
            },
        };
    }
    catch (err) {
        return {
            enabled: false,
            required: true,
            certPath,
            keyPath,
            caPath,
            error: `gateway tls: failed to load cert (${String(err)})`,
        };
    }
}
