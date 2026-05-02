"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isDriveLessWindowsRootedPath = isDriveLessWindowsRootedPath;
exports.resolveExecutablePathCandidate = resolveExecutablePathCandidate;
exports.isExecutableFile = isExecutableFile;
exports.resolveExecutableFromPathEnv = resolveExecutableFromPathEnv;
exports.resolveExecutablePath = resolveExecutablePath;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const home_dir_js_1 = require("./home-dir.js");
function isDriveLessWindowsRootedPath(value) {
    return process.platform === "win32" && /^:[\\/]/.test(value);
}
function resolveExecutablePathCandidate(rawExecutable, options) {
    const expanded = rawExecutable.startsWith("~")
        ? (0, home_dir_js_1.expandHomePrefix)(rawExecutable, { env: options?.env })
        : rawExecutable;
    if (isDriveLessWindowsRootedPath(expanded)) {
        return undefined;
    }
    const hasPathSeparator = expanded.includes("/") || expanded.includes("\\");
    if (options?.requirePathSeparator && !hasPathSeparator) {
        return undefined;
    }
    if (!hasPathSeparator) {
        return expanded;
    }
    if (node_path_1.default.isAbsolute(expanded)) {
        return expanded;
    }
    const base = options?.cwd && options.cwd.trim() ? options.cwd.trim() : process.cwd();
    return node_path_1.default.resolve(base, expanded);
}
function resolveWindowsExecutableExtensions(executable, env) {
    if (process.platform !== "win32") {
        return [""];
    }
    if (node_path_1.default.extname(executable).length > 0) {
        return [""];
    }
    return [
        "",
        ...(env?.PATHEXT ??
            env?.Pathext ??
            process.env.PATHEXT ??
            process.env.Pathext ??
            ".EXE;.CMD;.BAT;.COM")
            .split(";")
            .map((ext) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(ext)),
    ];
}
function resolveWindowsExecutableExtSet(env) {
    return new Set((env?.PATHEXT ??
        env?.Pathext ??
        process.env.PATHEXT ??
        process.env.Pathext ??
        ".EXE;.CMD;.BAT;.COM")
        .split(";")
        .map((ext) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(ext))
        .filter(Boolean));
}
function isExecutableFile(filePath) {
    try {
        const stat = node_fs_1.default.statSync(filePath);
        if (!stat.isFile()) {
            return false;
        }
        if (process.platform === "win32") {
            const ext = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.extname(filePath));
            if (!ext) {
                return true;
            }
            return resolveWindowsExecutableExtSet(undefined).has(ext);
        }
        node_fs_1.default.accessSync(filePath, node_fs_1.default.constants.X_OK);
        return true;
    }
    catch {
        return false;
    }
}
function resolveExecutableFromPathEnv(executable, pathEnv, env) {
    const entries = pathEnv.split(node_path_1.default.delimiter).filter(Boolean);
    const extensions = resolveWindowsExecutableExtensions(executable, env);
    for (const entry of entries) {
        for (const ext of extensions) {
            const candidate = node_path_1.default.join(entry, executable + ext);
            if (isExecutableFile(candidate)) {
                return candidate;
            }
        }
    }
    return undefined;
}
function resolveExecutablePath(rawExecutable, options) {
    const candidate = resolveExecutablePathCandidate(rawExecutable, options);
    if (!candidate) {
        return undefined;
    }
    if (candidate.includes("/") || candidate.includes("\\")) {
        return isExecutableFile(candidate) ? candidate : undefined;
    }
    const envPath = options?.env?.PATH ?? options?.env?.Path ?? process.env.PATH ?? process.env.Path ?? "";
    return resolveExecutableFromPathEnv(candidate, envPath, options?.env);
}
