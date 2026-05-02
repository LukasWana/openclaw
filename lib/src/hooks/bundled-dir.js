"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveBundledHooksDir = resolveBundledHooksDir;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
function resolveBundledHooksDir() {
    const override = process.env.OPENCLAW_BUNDLED_HOOKS_DIR?.trim();
    if (override) {
        return override;
    }
    // bun --compile: ship a sibling `hooks/bundled/` next to the executable.
    try {
        const execDir = node_path_1.default.dirname(process.execPath);
        const sibling = node_path_1.default.join(execDir, "hooks", "bundled");
        if (node_fs_1.default.existsSync(sibling)) {
            return sibling;
        }
    }
    catch {
        // ignore
    }
    // npm: resolve `<packageRoot>/dist/hooks/bundled` relative to this module (compiled hooks).
    // This path works when installed via npm: node_modules/openclaw/dist/hooks/bundled-dir.js
    try {
        const moduleDir = node_path_1.default.dirname((0, node_url_1.fileURLToPath)(import.meta.url));
        const distBundled = node_path_1.default.join(moduleDir, "bundled");
        if (node_fs_1.default.existsSync(distBundled)) {
            return distBundled;
        }
    }
    catch {
        // ignore
    }
    // dev: resolve `<packageRoot>/src/hooks/bundled` relative to dist/hooks/bundled-dir.js
    // This path works in dev: dist/hooks/bundled-dir.js -> ../../src/hooks/bundled
    try {
        const moduleDir = node_path_1.default.dirname((0, node_url_1.fileURLToPath)(import.meta.url));
        const root = node_path_1.default.resolve(moduleDir, "..", "..");
        const srcBundled = node_path_1.default.join(root, "src", "hooks", "bundled");
        if (node_fs_1.default.existsSync(srcBundled)) {
            return srcBundled;
        }
    }
    catch {
        // ignore
    }
    return undefined;
}
