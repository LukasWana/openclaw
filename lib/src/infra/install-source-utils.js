"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildNpmResolutionFields = buildNpmResolutionFields;
exports.withTempDir = withTempDir;
exports.resolveArchiveSourcePath = resolveArchiveSourcePath;
exports.packNpmSpecToArchive = packNpmSpecToArchive;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const exec_js_1 = require("../process/exec.js");
const utils_js_1 = require("../utils.js");
const archive_js_1 = require("./archive.js");
function buildNpmResolutionFields(resolution) {
    return {
        resolvedName: resolution?.name,
        resolvedVersion: resolution?.version,
        resolvedSpec: resolution?.resolvedSpec,
        integrity: resolution?.integrity,
        shasum: resolution?.shasum,
        resolvedAt: resolution?.resolvedAt,
    };
}
async function withTempDir(prefix, fn) {
    const tmpDir = await promises_1.default.mkdtemp(node_path_1.default.join(node_os_1.default.tmpdir(), prefix));
    try {
        return await fn(tmpDir);
    }
    finally {
        await promises_1.default.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
    }
}
async function resolveArchiveSourcePath(archivePath) {
    const resolved = (0, utils_js_1.resolveUserPath)(archivePath);
    if (!(await (0, archive_js_1.fileExists)(resolved))) {
        return { ok: false, error: `archive not found: ${resolved}` };
    }
    if (!(0, archive_js_1.resolveArchiveKind)(resolved)) {
        return { ok: false, error: `unsupported archive: ${resolved}` };
    }
    return { ok: true, path: resolved };
}
function toOptionalString(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}
function parseResolvedSpecFromId(id) {
    const at = id.lastIndexOf("@");
    if (at <= 0 || at >= id.length - 1) {
        return undefined;
    }
    const name = id.slice(0, at).trim();
    const version = id.slice(at + 1).trim();
    if (!name || !version) {
        return undefined;
    }
    return `${name}@${version}`;
}
function normalizeNpmPackEntry(entry) {
    if (!entry || typeof entry !== "object") {
        return null;
    }
    const rec = entry;
    const name = toOptionalString(rec.name);
    const version = toOptionalString(rec.version);
    const id = toOptionalString(rec.id);
    const resolvedSpec = (name && version ? `${name}@${version}` : undefined) ??
        (id ? parseResolvedSpecFromId(id) : undefined);
    return {
        filename: toOptionalString(rec.filename),
        metadata: {
            name,
            version,
            resolvedSpec,
            integrity: toOptionalString(rec.integrity),
            shasum: toOptionalString(rec.shasum),
        },
    };
}
function parseNpmPackJsonOutput(raw) {
    const trimmed = raw.trim();
    if (!trimmed) {
        return null;
    }
    const candidates = [trimmed];
    const arrayStart = trimmed.indexOf("[");
    if (arrayStart > 0) {
        candidates.push(trimmed.slice(arrayStart));
    }
    for (const candidate of candidates) {
        let parsed;
        try {
            parsed = JSON.parse(candidate);
        }
        catch {
            continue;
        }
        const entries = Array.isArray(parsed) ? parsed : [parsed];
        let fallback = null;
        for (let i = entries.length - 1; i >= 0; i -= 1) {
            const normalized = normalizeNpmPackEntry(entries[i]);
            if (!normalized) {
                continue;
            }
            if (!fallback) {
                fallback = normalized;
            }
            if (normalized.filename) {
                return normalized;
            }
        }
        if (fallback) {
            return fallback;
        }
    }
    return null;
}
function parsePackedArchiveFromStdout(stdout) {
    const lines = stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    for (let index = lines.length - 1; index >= 0; index -= 1) {
        const line = lines[index];
        const match = line?.match(/([^\s"']+\.tgz)/);
        if (match?.[1]) {
            return match[1];
        }
    }
    return undefined;
}
async function findPackedArchiveInDir(cwd) {
    const entries = await promises_1.default.readdir(cwd, { withFileTypes: true }).catch(() => []);
    const archives = entries.filter((entry) => entry.isFile() && entry.name.endsWith(".tgz"));
    if (archives.length === 0) {
        return undefined;
    }
    if (archives.length === 1) {
        return archives[0]?.name;
    }
    const sortedByMtime = await Promise.all(archives.map(async (entry) => ({
        name: entry.name,
        mtimeMs: (await promises_1.default.stat(node_path_1.default.join(cwd, entry.name))).mtimeMs,
    })));
    sortedByMtime.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return sortedByMtime[0]?.name;
}
async function packNpmSpecToArchive(params) {
    const res = await (0, exec_js_1.runCommandWithTimeout)(["npm", "pack", params.spec, "--ignore-scripts", "--json"], {
        timeoutMs: Math.max(params.timeoutMs, 300000),
        cwd: params.cwd,
        env: {
            COREPACK_ENABLE_DOWNLOAD_PROMPT: "0",
            NPM_CONFIG_IGNORE_SCRIPTS: "true",
        },
    });
    if (res.code !== 0) {
        const raw = res.stderr.trim() || res.stdout.trim();
        if (/E404|is not in this registry/i.test(raw)) {
            return {
                ok: false,
                error: `Package not found on npm: ${params.spec}. See https://docs.openclaw.ai/tools/plugin for installable plugins.`,
            };
        }
        return { ok: false, error: `npm pack failed: ${raw}` };
    }
    const parsedJson = parseNpmPackJsonOutput(res.stdout || "");
    let packed = parsedJson?.filename ?? parsePackedArchiveFromStdout(res.stdout || "");
    if (!packed) {
        packed = await findPackedArchiveInDir(params.cwd);
    }
    if (!packed) {
        return { ok: false, error: "npm pack produced no archive" };
    }
    let archivePath = node_path_1.default.isAbsolute(packed) ? packed : node_path_1.default.join(params.cwd, packed);
    if (!(await (0, archive_js_1.fileExists)(archivePath))) {
        const fallbackPacked = await findPackedArchiveInDir(params.cwd);
        if (!fallbackPacked) {
            return { ok: false, error: "npm pack produced no archive" };
        }
        archivePath = node_path_1.default.join(params.cwd, fallbackPacked);
    }
    return {
        ok: true,
        archivePath,
        metadata: parsedJson?.metadata ?? {},
    };
}
