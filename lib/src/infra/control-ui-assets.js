"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveControlUiDistIndexPathForRoot = resolveControlUiDistIndexPathForRoot;
exports.resolveControlUiDistIndexHealth = resolveControlUiDistIndexHealth;
exports.resolveControlUiRepoRoot = resolveControlUiRepoRoot;
exports.resolveControlUiDistIndexPath = resolveControlUiDistIndexPath;
exports.resolveControlUiRootOverrideSync = resolveControlUiRootOverrideSync;
exports.resolveControlUiRootSync = resolveControlUiRootSync;
exports.isPackageProvenControlUiRootSync = isPackageProvenControlUiRootSync;
exports.ensureControlUiAssetsBuilt = ensureControlUiAssetsBuilt;
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const exec_js_1 = require("../process/exec.js");
const runtime_js_1 = require("../runtime.js");
const controlUiFsRuntime = __importStar(require("./control-ui-assets.fs.runtime.js"));
const openclaw_root_js_1 = require("./openclaw-root.js");
const CONTROL_UI_DIST_PATH_SEGMENTS = ["dist", "control-ui", "index.html"];
function resolveControlUiDistIndexPathForRoot(root) {
    return node_path_1.default.join(root, ...CONTROL_UI_DIST_PATH_SEGMENTS);
}
async function resolveControlUiDistIndexHealth(opts = {}) {
    const indexPath = opts.root
        ? resolveControlUiDistIndexPathForRoot(opts.root)
        : await resolveControlUiDistIndexPath({
            argv1: opts.argv1 ?? process.argv[1],
            moduleUrl: opts.moduleUrl,
        });
    return {
        indexPath,
        exists: Boolean(indexPath && controlUiFsRuntime.existsSync(indexPath)),
    };
}
function resolveControlUiRepoRoot(argv1 = process.argv[1]) {
    if (!argv1) {
        return null;
    }
    const normalized = node_path_1.default.resolve(argv1);
    const parts = normalized.split(node_path_1.default.sep);
    const srcIndex = parts.lastIndexOf("src");
    if (srcIndex !== -1) {
        const root = parts.slice(0, srcIndex).join(node_path_1.default.sep);
        if (controlUiFsRuntime.existsSync(node_path_1.default.join(root, "ui", "vite.config.ts"))) {
            return root;
        }
    }
    let dir = node_path_1.default.dirname(normalized);
    for (let i = 0; i < 8; i++) {
        if (controlUiFsRuntime.existsSync(node_path_1.default.join(dir, "package.json")) &&
            controlUiFsRuntime.existsSync(node_path_1.default.join(dir, "ui", "vite.config.ts"))) {
            return dir;
        }
        const parent = node_path_1.default.dirname(dir);
        if (parent === dir) {
            break;
        }
        dir = parent;
    }
    return null;
}
async function resolveControlUiDistIndexPath(argv1OrOpts) {
    const argv1 = typeof argv1OrOpts === "string" ? argv1OrOpts : (argv1OrOpts?.argv1 ?? process.argv[1]);
    const moduleUrl = typeof argv1OrOpts === "object" ? argv1OrOpts?.moduleUrl : undefined;
    if (!argv1) {
        return null;
    }
    const normalized = node_path_1.default.resolve(argv1);
    const entrypointCandidates = [normalized];
    try {
        const realpathEntrypoint = controlUiFsRuntime.realpathSync(normalized);
        if (realpathEntrypoint !== normalized) {
            entrypointCandidates.push(realpathEntrypoint);
        }
    }
    catch {
        // Ignore missing/non-realpath argv1 and keep path-based candidates.
    }
    // Case 1: entrypoint is directly inside dist/ (e.g., dist/entry.js).
    // Include symlink-resolved argv1 so global wrappers (e.g. Bun) still map to dist/control-ui.
    for (const entrypoint of entrypointCandidates) {
        const distDir = node_path_1.default.dirname(entrypoint);
        if (node_path_1.default.basename(distDir) === "dist") {
            return node_path_1.default.join(distDir, "control-ui", "index.html");
        }
    }
    const packageRoot = await (0, openclaw_root_js_1.resolveOpenClawPackageRoot)({ argv1: normalized, moduleUrl });
    if (packageRoot) {
        return node_path_1.default.join(packageRoot, "dist", "control-ui", "index.html");
    }
    // Fallback: traverse up and find package.json with name "openclaw" + dist/control-ui/index.html
    // This handles global installs where path-based resolution might fail.
    const fallbackStartDirs = new Set(entrypointCandidates.map((candidate) => node_path_1.default.dirname(candidate)));
    for (const startDir of fallbackStartDirs) {
        let dir = startDir;
        for (let i = 0; i < 8; i++) {
            const pkgJsonPath = node_path_1.default.join(dir, "package.json");
            const indexPath = node_path_1.default.join(dir, "dist", "control-ui", "index.html");
            if (controlUiFsRuntime.existsSync(pkgJsonPath)) {
                try {
                    const raw = controlUiFsRuntime.readFileSync(pkgJsonPath, "utf-8");
                    const parsed = JSON.parse(raw);
                    if (parsed.name === "openclaw") {
                        return controlUiFsRuntime.existsSync(indexPath) ? indexPath : null;
                    }
                    // Stop at the first package boundary to avoid resolving through unrelated ancestors.
                    break;
                }
                catch {
                    // Invalid package.json at package boundary; abort this candidate chain.
                    break;
                }
            }
            const parent = node_path_1.default.dirname(dir);
            if (parent === dir) {
                break;
            }
            dir = parent;
        }
    }
    return null;
}
function pathsMatchByRealpathOrResolve(left, right) {
    let realLeft;
    let realRight;
    try {
        realLeft = controlUiFsRuntime.realpathSync(left);
    }
    catch {
        realLeft = node_path_1.default.resolve(left);
    }
    try {
        realRight = controlUiFsRuntime.realpathSync(right);
    }
    catch {
        realRight = node_path_1.default.resolve(right);
    }
    return realLeft === realRight;
}
function addCandidate(candidates, value) {
    if (!value) {
        return;
    }
    candidates.add(node_path_1.default.resolve(value));
}
function resolveControlUiRootOverrideSync(rootOverride) {
    const resolved = node_path_1.default.resolve(rootOverride);
    try {
        const stats = controlUiFsRuntime.statSync(resolved);
        if (stats.isFile()) {
            return node_path_1.default.basename(resolved) === "index.html" ? node_path_1.default.dirname(resolved) : null;
        }
        if (stats.isDirectory()) {
            const indexPath = node_path_1.default.join(resolved, "index.html");
            return controlUiFsRuntime.existsSync(indexPath) ? resolved : null;
        }
    }
    catch {
        return null;
    }
    return null;
}
function resolveControlUiRootSync(opts = {}) {
    const candidates = new Set();
    const argv1 = opts.argv1 ?? process.argv[1];
    const cwd = opts.cwd ?? process.cwd();
    const moduleDir = opts.moduleUrl ? node_path_1.default.dirname((0, node_url_1.fileURLToPath)(opts.moduleUrl)) : null;
    const argv1Dir = argv1 ? node_path_1.default.dirname(node_path_1.default.resolve(argv1)) : null;
    const argv1RealpathDir = (() => {
        if (!argv1) {
            return null;
        }
        try {
            return node_path_1.default.dirname(controlUiFsRuntime.realpathSync(node_path_1.default.resolve(argv1)));
        }
        catch {
            return null;
        }
    })();
    const execDir = (() => {
        try {
            const execPath = opts.execPath ?? process.execPath;
            return node_path_1.default.dirname(controlUiFsRuntime.realpathSync(execPath));
        }
        catch {
            return null;
        }
    })();
    const packageRoot = (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({
        argv1,
        moduleUrl: opts.moduleUrl,
        cwd,
    });
    // Packaged app: prefer bundled resources, then support legacy alongside-executable layout.
    addCandidate(candidates, execDir ? node_path_1.default.join(execDir, "../Resources/control-ui") : null);
    addCandidate(candidates, execDir ? node_path_1.default.join(execDir, "control-ui") : null);
    if (moduleDir) {
        // dist/<bundle>.js -> dist/control-ui
        addCandidate(candidates, node_path_1.default.join(moduleDir, "control-ui"));
        // dist/gateway/control-ui.js -> dist/control-ui
        addCandidate(candidates, node_path_1.default.join(moduleDir, "../control-ui"));
        // src/gateway/control-ui.ts -> dist/control-ui
        addCandidate(candidates, node_path_1.default.join(moduleDir, "../../dist/control-ui"));
    }
    if (argv1Dir) {
        // openclaw.mjs or dist/<bundle>.js
        addCandidate(candidates, node_path_1.default.join(argv1Dir, "dist", "control-ui"));
        addCandidate(candidates, node_path_1.default.join(argv1Dir, "control-ui"));
    }
    if (argv1RealpathDir && argv1RealpathDir !== argv1Dir) {
        // Symlinked wrappers (e.g. ~/.bun/bin/openclaw -> .../dist/index.js)
        addCandidate(candidates, node_path_1.default.join(argv1RealpathDir, "dist", "control-ui"));
        addCandidate(candidates, node_path_1.default.join(argv1RealpathDir, "control-ui"));
    }
    if (packageRoot) {
        addCandidate(candidates, node_path_1.default.join(packageRoot, "dist", "control-ui"));
    }
    addCandidate(candidates, node_path_1.default.join(cwd, "dist", "control-ui"));
    for (const dir of candidates) {
        const indexPath = node_path_1.default.join(dir, "index.html");
        if (controlUiFsRuntime.existsSync(indexPath)) {
            return dir;
        }
    }
    return null;
}
function isPackageProvenControlUiRootSync(root, opts = {}) {
    const argv1 = opts.argv1 ?? process.argv[1];
    const cwd = opts.cwd ?? process.cwd();
    const packageRoot = (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({
        argv1,
        moduleUrl: opts.moduleUrl,
        cwd,
    });
    if (!packageRoot) {
        return false;
    }
    const packageDistRoot = node_path_1.default.join(packageRoot, "dist", "control-ui");
    return pathsMatchByRealpathOrResolve(root, packageDistRoot);
}
function summarizeCommandOutput(text) {
    const lines = text
        .split(/\r?\n/g)
        .map((l) => l.trim())
        .filter(Boolean);
    if (!lines.length) {
        return undefined;
    }
    const last = lines.at(-1);
    if (!last) {
        return undefined;
    }
    return last.length > 240 ? `${last.slice(0, 239)}…` : last;
}
async function ensureControlUiAssetsBuilt(runtime = runtime_js_1.defaultRuntime, opts) {
    const health = await resolveControlUiDistIndexHealth({ argv1: process.argv[1] });
    const indexFromDist = health.indexPath;
    if (health.exists) {
        return { ok: true, built: false };
    }
    const repoRoot = resolveControlUiRepoRoot(process.argv[1]);
    if (!repoRoot) {
        const hint = indexFromDist
            ? `Missing Control UI assets at ${indexFromDist}`
            : "Missing Control UI assets";
        return {
            ok: false,
            built: false,
            message: `${hint}. Build them with \`pnpm ui:build\` (auto-installs UI deps).`,
        };
    }
    const indexPath = resolveControlUiDistIndexPathForRoot(repoRoot);
    if (controlUiFsRuntime.existsSync(indexPath)) {
        return { ok: true, built: false };
    }
    const uiScript = node_path_1.default.join(repoRoot, "scripts", "ui.js");
    if (!controlUiFsRuntime.existsSync(uiScript)) {
        return {
            ok: false,
            built: false,
            message: `Control UI assets missing but ${uiScript} is unavailable.`,
        };
    }
    runtime.log("Control UI assets missing; building (ui:build, auto-installs UI deps)…");
    const build = await (0, exec_js_1.runCommandWithTimeout)([process.execPath, uiScript, "build"], {
        cwd: repoRoot,
        timeoutMs: opts?.timeoutMs ?? 10 * 60000,
    });
    if (build.code !== 0) {
        return {
            ok: false,
            built: false,
            message: `Control UI build failed: ${summarizeCommandOutput(build.stderr) ?? `exit ${build.code}`}`,
        };
    }
    if (!controlUiFsRuntime.existsSync(indexPath)) {
        return {
            ok: false,
            built: true,
            message: `Control UI build completed but ${indexPath} is still missing.`,
        };
    }
    return { ok: true, built: true };
}
