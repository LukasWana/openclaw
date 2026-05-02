"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readPackageVersion = readPackageVersion;
exports.readPackageName = readPackageName;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
async function readPackageVersion(root) {
    try {
        const raw = await promises_1.default.readFile(node_path_1.default.join(root, "package.json"), "utf-8");
        const parsed = JSON.parse(raw);
        const version = parsed?.version?.trim();
        return version ? version : null;
    }
    catch {
        return null;
    }
}
async function readPackageName(root) {
    try {
        const raw = await promises_1.default.readFile(node_path_1.default.join(root, "package.json"), "utf-8");
        const parsed = JSON.parse(raw);
        const name = parsed?.name?.trim();
        return name ? name : null;
    }
    catch {
        return null;
    }
}
