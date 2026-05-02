"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectPackageManager = detectPackageManager;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
async function detectPackageManager(root) {
    try {
        const raw = await promises_1.default.readFile(node_path_1.default.join(root, "package.json"), "utf-8");
        const parsed = JSON.parse(raw);
        const pm = parsed?.packageManager?.split("@")[0]?.trim();
        if (pm === "pnpm" || pm === "bun" || pm === "npm") {
            return pm;
        }
    }
    catch {
        // ignore
    }
    const files = await promises_1.default.readdir(root).catch(() => []);
    if (files.includes("pnpm-lock.yaml")) {
        return "pnpm";
    }
    if (files.includes("bun.lock") || files.includes("bun.lockb")) {
        return "bun";
    }
    if (files.includes("package-lock.json")) {
        return "npm";
    }
    return null;
}
