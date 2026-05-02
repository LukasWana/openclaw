"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveBundledSkillsDir = resolveBundledSkillsDir;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const openclaw_root_js_1 = require("../../infra/openclaw-root.js");
function looksLikeSkillsDir(dir) {
    try {
        const entries = node_fs_1.default.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
            if (entry.name.startsWith(".")) {
                continue;
            }
            const fullPath = node_path_1.default.join(dir, entry.name);
            if (entry.isFile() && entry.name.endsWith(".md")) {
                return true;
            }
            if (entry.isDirectory()) {
                if (node_fs_1.default.existsSync(node_path_1.default.join(fullPath, "SKILL.md"))) {
                    return true;
                }
            }
        }
    }
    catch {
        return false;
    }
    return false;
}
function resolveBundledSkillsDir(opts = {}) {
    const override = process.env.OPENCLAW_BUNDLED_SKILLS_DIR?.trim();
    if (override) {
        return override;
    }
    // bun --compile: ship a sibling `skills/` next to the executable.
    try {
        const execPath = opts.execPath ?? process.execPath;
        const execDir = node_path_1.default.dirname(execPath);
        const sibling = node_path_1.default.join(execDir, "skills");
        if (node_fs_1.default.existsSync(sibling)) {
            return sibling;
        }
    }
    catch {
        // ignore
    }
    // npm/dev: resolve `<packageRoot>/skills` relative to this module.
    try {
        const moduleUrl = opts.moduleUrl ?? import.meta.url;
        const moduleDir = node_path_1.default.dirname((0, node_url_1.fileURLToPath)(moduleUrl));
        const argv1 = opts.argv1 ?? process.argv[1];
        const cwd = opts.cwd ?? process.cwd();
        const packageRoot = (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({
            argv1,
            moduleUrl,
            cwd,
        });
        if (packageRoot) {
            const candidate = node_path_1.default.join(packageRoot, "skills");
            if (looksLikeSkillsDir(candidate)) {
                return candidate;
            }
        }
        let current = moduleDir;
        for (let depth = 0; depth < 6; depth += 1) {
            const candidate = node_path_1.default.join(current, "skills");
            if (looksLikeSkillsDir(candidate)) {
                return candidate;
            }
            const next = node_path_1.default.dirname(current);
            if (next === current) {
                break;
            }
            current = next;
        }
    }
    catch {
        // ignore
    }
    return undefined;
}
