"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveWindowsExecutablePath = resolveWindowsExecutablePath;
exports.resolveWindowsSpawnProgramCandidate = resolveWindowsSpawnProgramCandidate;
exports.applyWindowsSpawnProgramPolicy = applyWindowsSpawnProgramPolicy;
exports.resolveWindowsSpawnProgram = resolveWindowsSpawnProgram;
exports.materializeWindowsSpawnProgram = materializeWindowsSpawnProgram;
const node_fs_1 = require("node:fs");
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
function isFilePath(candidate) {
    try {
        return (0, node_fs_1.statSync)(candidate).isFile();
    }
    catch {
        return false;
    }
}
/** Resolve a Windows command name through PATH and PATHEXT so wrapper inspection sees the real file. */
function resolveWindowsExecutablePath(command, env) {
    if (command.includes("/") || command.includes("\\") || node_path_1.default.isAbsolute(command)) {
        return command;
    }
    const pathValue = env.PATH ?? env.Path ?? process.env.PATH ?? process.env.Path ?? "";
    const pathEntries = pathValue
        .split(";")
        .map((entry) => entry.trim())
        .filter(Boolean);
    const hasExtension = node_path_1.default.extname(command).length > 0;
    const pathExtRaw = env.PATHEXT ??
        env.Pathext ??
        process.env.PATHEXT ??
        process.env.Pathext ??
        ".EXE;.CMD;.BAT;.COM";
    const pathExt = hasExtension
        ? [""]
        : pathExtRaw
            .split(";")
            .map((ext) => ext.trim())
            .filter(Boolean)
            .map((ext) => (ext.startsWith(".") ? ext : `.${ext}`));
    for (const dir of pathEntries) {
        for (const ext of pathExt) {
            const normalizedExt = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(ext);
            const uppercaseExt = ext.toUpperCase();
            for (const candidateExt of [ext, normalizedExt, uppercaseExt]) {
                const candidate = node_path_1.default.join(dir, `${command}${candidateExt}`);
                if (isFilePath(candidate)) {
                    return candidate;
                }
            }
        }
    }
    return command;
}
function resolveEntrypointFromCmdShim(wrapperPath) {
    if (!isFilePath(wrapperPath)) {
        return null;
    }
    try {
        const content = (0, node_fs_1.readFileSync)(wrapperPath, "utf8");
        const candidates = [];
        for (const match of content.matchAll(/"([^"\r\n]*)"/g)) {
            const token = match[1] ?? "";
            const relMatch = token.match(/%~?dp0%?\s*[\\/]*(.*)$/i);
            const relative = relMatch?.[1]?.trim();
            if (!relative) {
                continue;
            }
            const normalizedRelative = relative.replace(/[\\/]+/g, node_path_1.default.sep).replace(/^[\\/]+/, "");
            const candidate = node_path_1.default.resolve(node_path_1.default.dirname(wrapperPath), normalizedRelative);
            if (isFilePath(candidate)) {
                candidates.push(candidate);
            }
        }
        const nonNode = candidates.find((candidate) => {
            const base = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.basename(candidate));
            return base !== "node.exe" && base !== "node";
        });
        return nonNode ?? null;
    }
    catch {
        return null;
    }
}
function resolveBinEntry(packageName, binField) {
    if (typeof binField === "string") {
        const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(binField);
        return trimmed || null;
    }
    if (!binField || typeof binField !== "object") {
        return null;
    }
    if (packageName) {
        const preferred = binField[packageName];
        const normalizedPreferred = typeof preferred === "string" ? (0, string_coerce_js_1.normalizeOptionalString)(preferred) : undefined;
        if (normalizedPreferred) {
            return normalizedPreferred;
        }
    }
    for (const value of Object.values(binField)) {
        const normalizedValue = typeof value === "string" ? (0, string_coerce_js_1.normalizeOptionalString)(value) : undefined;
        if (normalizedValue) {
            return normalizedValue;
        }
    }
    return null;
}
function resolveEntrypointFromPackageJson(wrapperPath, packageName) {
    if (!packageName) {
        return null;
    }
    const wrapperDir = node_path_1.default.dirname(wrapperPath);
    const packageDirs = [
        node_path_1.default.resolve(wrapperDir, "..", packageName),
        node_path_1.default.resolve(wrapperDir, "node_modules", packageName),
    ];
    for (const packageDir of packageDirs) {
        const packageJsonPath = node_path_1.default.join(packageDir, "package.json");
        if (!isFilePath(packageJsonPath)) {
            continue;
        }
        try {
            const packageJson = JSON.parse((0, node_fs_1.readFileSync)(packageJsonPath, "utf8"));
            const entryRel = resolveBinEntry(packageName, packageJson.bin);
            if (!entryRel) {
                continue;
            }
            const entryPath = node_path_1.default.resolve(packageDir, entryRel);
            if (isFilePath(entryPath)) {
                return entryPath;
            }
        }
        catch {
            // Ignore malformed package metadata.
        }
    }
    return null;
}
/** Resolve the safest direct spawn candidate for Windows wrappers, scripts, and binaries. */
function resolveWindowsSpawnProgramCandidate(params) {
    const platform = params.platform ?? process.platform;
    const env = params.env ?? process.env;
    const execPath = params.execPath ?? process.execPath;
    if (platform !== "win32") {
        return {
            command: params.command,
            leadingArgv: [],
            resolution: "direct",
        };
    }
    const resolvedCommand = resolveWindowsExecutablePath(params.command, env);
    const ext = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.extname(resolvedCommand));
    if (ext === ".js" || ext === ".cjs" || ext === ".mjs") {
        return {
            command: execPath,
            leadingArgv: [resolvedCommand],
            resolution: "node-entrypoint",
            windowsHide: true,
        };
    }
    if (ext === ".cmd" || ext === ".bat") {
        const entrypoint = resolveEntrypointFromCmdShim(resolvedCommand) ??
            resolveEntrypointFromPackageJson(resolvedCommand, params.packageName);
        if (entrypoint) {
            const entryExt = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.extname(entrypoint));
            if (entryExt === ".exe") {
                return {
                    command: entrypoint,
                    leadingArgv: [],
                    resolution: "exe-entrypoint",
                    windowsHide: true,
                };
            }
            return {
                command: execPath,
                leadingArgv: [entrypoint],
                resolution: "node-entrypoint",
                windowsHide: true,
            };
        }
        return {
            command: resolvedCommand,
            leadingArgv: [],
            resolution: "unresolved-wrapper",
        };
    }
    return {
        command: resolvedCommand,
        leadingArgv: [],
        resolution: "direct",
    };
}
/** Apply shell-fallback policy when Windows wrapper resolution could not find a direct entrypoint. */
function applyWindowsSpawnProgramPolicy(params) {
    if (params.candidate.resolution !== "unresolved-wrapper") {
        return {
            command: params.candidate.command,
            leadingArgv: params.candidate.leadingArgv,
            resolution: params.candidate.resolution,
            windowsHide: params.candidate.windowsHide,
        };
    }
    if (params.allowShellFallback === true) {
        return {
            command: params.candidate.command,
            leadingArgv: [],
            resolution: "shell-fallback",
            shell: true,
        };
    }
    throw new Error(`${node_path_1.default.basename(params.candidate.command)} wrapper resolved, but no executable/Node entrypoint could be resolved without shell execution.`);
}
/** Resolve the final Windows spawn program after candidate discovery and fallback policy. */
function resolveWindowsSpawnProgram(params) {
    const candidate = resolveWindowsSpawnProgramCandidate(params);
    return applyWindowsSpawnProgramPolicy({
        candidate,
        allowShellFallback: params.allowShellFallback,
    });
}
/** Combine a resolved Windows spawn program with call-site argv for actual process launch. */
function materializeWindowsSpawnProgram(program, argv) {
    return {
        command: program.command,
        argv: [...program.leadingArgv, ...argv],
        resolution: program.resolution,
        shell: program.shell,
        windowsHide: program.windowsHide,
    };
}
