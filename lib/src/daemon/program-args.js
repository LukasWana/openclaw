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
exports.resolveGatewayProgramArguments = resolveGatewayProgramArguments;
exports.resolveNodeProgramArguments = resolveNodeProgramArguments;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const gateway_entrypoint_js_1 = require("./gateway-entrypoint.js");
const runtime_binary_js_1 = require("./runtime-binary.js");
async function resolveCliEntrypointPathForService() {
    const argv1 = process.argv[1];
    if (!argv1) {
        throw new Error("Unable to resolve CLI entrypoint path");
    }
    const normalized = node_path_1.default.resolve(argv1);
    const resolvedPath = await resolveRealpathSafe(normalized);
    const looksLikeDist = (0, gateway_entrypoint_js_1.isGatewayDistEntrypointPath)(resolvedPath);
    if (looksLikeDist) {
        const preferredDistEntrypoint = await (0, gateway_entrypoint_js_1.findFirstAccessibleGatewayEntrypoint)((0, gateway_entrypoint_js_1.buildGatewayDistEntrypointCandidates)(normalized, resolvedPath), async (candidate) => {
            try {
                await promises_1.default.access(candidate);
                return true;
            }
            catch {
                return false;
            }
        });
        if (preferredDistEntrypoint) {
            return preferredDistEntrypoint;
        }
        // Prefer the original (possibly symlinked) path over the resolved realpath.
        // This keeps LaunchAgent/systemd paths stable across package version updates,
        // since symlinks like node_modules/openclaw -> .pnpm/openclaw@X.Y.Z/...
        // are automatically updated by pnpm, while the resolved path contains
        // version-specific directories that break after updates.
        const normalizedLooksLikeDist = (0, gateway_entrypoint_js_1.isGatewayDistEntrypointPath)(normalized);
        if (normalizedLooksLikeDist && normalized !== resolvedPath) {
            try {
                await promises_1.default.access(normalized);
                return normalized;
            }
            catch {
                // Fall through to return resolvedPath
            }
        }
        return resolvedPath;
    }
    const distCandidates = buildDistCandidates(resolvedPath, normalized);
    for (const candidate of distCandidates) {
        try {
            await promises_1.default.access(candidate);
            return candidate;
        }
        catch {
            // keep going
        }
    }
    throw new Error(`Cannot find built CLI at ${distCandidates.join(" or ")}. Run "pnpm build" first, or use dev mode.`);
}
async function resolveRealpathSafe(inputPath) {
    try {
        return await promises_1.default.realpath(inputPath);
    }
    catch {
        return inputPath;
    }
}
function buildDistCandidates(...inputs) {
    const candidates = [];
    const seen = new Set();
    for (const inputPath of inputs) {
        if (!inputPath) {
            continue;
        }
        const baseDir = node_path_1.default.dirname(inputPath);
        appendDistCandidates(candidates, seen, node_path_1.default.resolve(baseDir, ".."));
        appendDistCandidates(candidates, seen, baseDir);
        appendNodeModulesBinCandidates(candidates, seen, inputPath);
    }
    return candidates;
}
function appendDistCandidates(candidates, seen, baseDir) {
    const distDir = node_path_1.default.resolve(baseDir, "dist");
    const distEntries = [
        node_path_1.default.join(distDir, "index.js"),
        node_path_1.default.join(distDir, "index.mjs"),
        node_path_1.default.join(distDir, "entry.js"),
        node_path_1.default.join(distDir, "entry.mjs"),
    ];
    for (const entry of distEntries) {
        if (seen.has(entry)) {
            continue;
        }
        seen.add(entry);
        candidates.push(entry);
    }
}
function appendNodeModulesBinCandidates(candidates, seen, inputPath) {
    const parts = inputPath.split(node_path_1.default.sep);
    const binIndex = parts.lastIndexOf(".bin");
    if (binIndex <= 0) {
        return;
    }
    if (parts[binIndex - 1] !== "node_modules") {
        return;
    }
    const binName = node_path_1.default.basename(inputPath);
    const nodeModulesDir = parts.slice(0, binIndex).join(node_path_1.default.sep);
    const packageRoot = node_path_1.default.join(nodeModulesDir, binName);
    appendDistCandidates(candidates, seen, packageRoot);
}
function resolveRepoRootForDev() {
    const argv1 = process.argv[1];
    if (!argv1) {
        throw new Error("Unable to resolve repo root");
    }
    const normalized = node_path_1.default.resolve(argv1);
    const parts = normalized.split(node_path_1.default.sep);
    const srcIndex = parts.lastIndexOf("src");
    if (srcIndex === -1) {
        throw new Error("Dev mode requires running from repo (src/entry.ts)");
    }
    return parts.slice(0, srcIndex).join(node_path_1.default.sep);
}
async function resolveBunPath() {
    const bunPath = await resolveBinaryPath("bun");
    return bunPath;
}
async function resolveNodePath() {
    const nodePath = await resolveBinaryPath("node");
    return nodePath;
}
async function resolveBinaryPath(binary) {
    const { execFileSync } = await Promise.resolve().then(() => __importStar(require("node:child_process")));
    const cmd = process.platform === "win32" ? "where" : "which";
    try {
        const output = execFileSync(cmd, [binary], { encoding: "utf8" }).trim();
        const resolved = output.split(/\r?\n/)[0]?.trim();
        if (!resolved) {
            throw new Error("empty");
        }
        await promises_1.default.access(resolved);
        return resolved;
    }
    catch {
        if (binary === "bun") {
            throw new Error("Bun not found in PATH. Install bun: https://bun.sh");
        }
        throw new Error("Node not found in PATH. Install Node 24 (recommended) or Node 22 LTS (22.14+).");
    }
}
async function resolveCliProgramArguments(params) {
    const execPath = process.execPath;
    const runtime = params.runtime ?? "auto";
    if (runtime === "node") {
        const nodePath = params.nodePath ?? ((0, runtime_binary_js_1.isNodeRuntime)(execPath) ? execPath : await resolveNodePath());
        const cliEntrypointPath = await resolveCliEntrypointPathForService();
        return {
            programArguments: [nodePath, cliEntrypointPath, ...params.args],
        };
    }
    if (runtime === "bun") {
        if (params.dev) {
            const repoRoot = resolveRepoRootForDev();
            const devCliPath = node_path_1.default.join(repoRoot, "src", "entry.ts");
            await promises_1.default.access(devCliPath);
            const bunPath = (0, runtime_binary_js_1.isBunRuntime)(execPath) ? execPath : await resolveBunPath();
            return {
                programArguments: [bunPath, devCliPath, ...params.args],
                workingDirectory: repoRoot,
            };
        }
        const bunPath = (0, runtime_binary_js_1.isBunRuntime)(execPath) ? execPath : await resolveBunPath();
        const cliEntrypointPath = await resolveCliEntrypointPathForService();
        return {
            programArguments: [bunPath, cliEntrypointPath, ...params.args],
        };
    }
    if (!params.dev) {
        try {
            const cliEntrypointPath = await resolveCliEntrypointPathForService();
            return {
                programArguments: [execPath, cliEntrypointPath, ...params.args],
            };
        }
        catch (error) {
            // If running under bun or another runtime that can execute TS directly
            if (!(0, runtime_binary_js_1.isNodeRuntime)(execPath)) {
                return { programArguments: [execPath, ...params.args] };
            }
            throw error;
        }
    }
    // Dev mode: use bun to run TypeScript directly
    const repoRoot = resolveRepoRootForDev();
    const devCliPath = node_path_1.default.join(repoRoot, "src", "entry.ts");
    await promises_1.default.access(devCliPath);
    // If already running under bun, use current execPath
    if ((0, runtime_binary_js_1.isBunRuntime)(execPath)) {
        return {
            programArguments: [execPath, devCliPath, ...params.args],
            workingDirectory: repoRoot,
        };
    }
    // Otherwise resolve bun from PATH
    const bunPath = await resolveBunPath();
    return {
        programArguments: [bunPath, devCliPath, ...params.args],
        workingDirectory: repoRoot,
    };
}
async function resolveGatewayProgramArguments(params) {
    const gatewayArgs = ["gateway", "--port", String(params.port)];
    return resolveCliProgramArguments({
        args: gatewayArgs,
        dev: params.dev,
        runtime: params.runtime,
        nodePath: params.nodePath,
    });
}
async function resolveNodeProgramArguments(params) {
    const args = ["node", "run", "--host", params.host, "--port", String(params.port)];
    if (params.tls || params.tlsFingerprint) {
        args.push("--tls");
    }
    if (params.tlsFingerprint) {
        args.push("--tls-fingerprint", params.tlsFingerprint);
    }
    if (params.nodeId) {
        args.push("--node-id", params.nodeId);
    }
    if (params.displayName) {
        args.push("--display-name", params.displayName);
    }
    return resolveCliProgramArguments({
        args,
        dev: params.dev,
        runtime: params.runtime,
        nodePath: params.nodePath,
    });
}
