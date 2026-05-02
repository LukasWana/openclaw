"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.safeReadDir = safeReadDir;
exports.existsDir = existsDir;
exports.ensureDir = ensureDir;
exports.fileExists = fileExists;
exports.isLegacyWhatsAppAuthFile = isLegacyWhatsAppAuthFile;
exports.readSessionStoreJson5 = readSessionStoreJson5;
const node_fs_1 = __importDefault(require("node:fs"));
const json5_1 = __importDefault(require("json5"));
function safeReadDir(dir) {
    try {
        return node_fs_1.default.readdirSync(dir, { withFileTypes: true });
    }
    catch {
        return [];
    }
}
function existsDir(dir) {
    try {
        return node_fs_1.default.existsSync(dir) && node_fs_1.default.statSync(dir).isDirectory();
    }
    catch {
        return false;
    }
}
function ensureDir(dir) {
    node_fs_1.default.mkdirSync(dir, { recursive: true });
}
function fileExists(p) {
    try {
        return node_fs_1.default.existsSync(p) && node_fs_1.default.statSync(p).isFile();
    }
    catch {
        return false;
    }
}
function isLegacyWhatsAppAuthFile(name) {
    if (name === "creds.json" || name === "creds.json.bak") {
        return true;
    }
    if (!name.endsWith(".json")) {
        return false;
    }
    return /^(app-state-sync|session|sender-key|pre-key)-/.test(name);
}
function readSessionStoreJson5(storePath) {
    try {
        const raw = node_fs_1.default.readFileSync(storePath, "utf-8");
        const parsed = json5_1.default.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            return { store: parsed, ok: true };
        }
    }
    catch {
        // ignore
    }
    return { store: {}, ok: false };
}
