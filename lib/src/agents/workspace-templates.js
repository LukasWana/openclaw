"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveWorkspaceTemplateDir = resolveWorkspaceTemplateDir;
exports.resetWorkspaceTemplateDirCache = resetWorkspaceTemplateDirCache;
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const openclaw_root_js_1 = require("../infra/openclaw-root.js");
const utils_js_1 = require("../utils.js");
const FALLBACK_TEMPLATE_DIR = node_path_1.default.resolve(node_path_1.default.dirname((0, node_url_1.fileURLToPath)(import.meta.url)), "../../docs/reference/templates");
let cachedTemplateDir;
let resolvingTemplateDir;
async function resolveWorkspaceTemplateDir(opts) {
    if (cachedTemplateDir) {
        return cachedTemplateDir;
    }
    if (resolvingTemplateDir) {
        return resolvingTemplateDir;
    }
    resolvingTemplateDir = (async () => {
        const moduleUrl = opts?.moduleUrl ?? import.meta.url;
        const argv1 = opts?.argv1 ?? process.argv[1];
        const cwd = opts?.cwd ?? process.cwd();
        const packageRoot = await (0, openclaw_root_js_1.resolveOpenClawPackageRoot)({ moduleUrl, argv1, cwd });
        const candidates = [
            packageRoot ? node_path_1.default.join(packageRoot, "docs", "reference", "templates") : null,
            cwd ? node_path_1.default.resolve(cwd, "docs", "reference", "templates") : null,
            FALLBACK_TEMPLATE_DIR,
        ].filter(Boolean);
        for (const candidate of candidates) {
            if (await (0, utils_js_1.pathExists)(candidate)) {
                cachedTemplateDir = candidate;
                return candidate;
            }
        }
        cachedTemplateDir = candidates[0] ?? FALLBACK_TEMPLATE_DIR;
        return cachedTemplateDir;
    })();
    try {
        return await resolvingTemplateDir;
    }
    finally {
        resolvingTemplateDir = undefined;
    }
}
function resetWorkspaceTemplateDirCache() {
    cachedTemplateDir = undefined;
    resolvingTemplateDir = undefined;
}
