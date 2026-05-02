"use strict";
/**
 * Config includes: $include directive for modular configs
 *
 * @example
 * ```json5
 * {
 *   "$include": "./base.json5",           // single file
 *   "$include": ["./a.json5", "./b.json5"] // merge multiple
 * }
 * ```
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CircularIncludeError = exports.ConfigIncludeError = exports.MAX_INCLUDE_FILE_BYTES = exports.MAX_INCLUDE_DEPTH = exports.INCLUDE_KEY = void 0;
exports.deepMerge = deepMerge;
exports.readConfigIncludeFileWithGuards = readConfigIncludeFileWithGuards;
exports.resolveConfigIncludes = resolveConfigIncludes;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const json5_1 = __importDefault(require("json5"));
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const scan_paths_js_1 = require("../security/scan-paths.js");
const utils_js_1 = require("../utils.js");
const prototype_keys_js_1 = require("./prototype-keys.js");
exports.INCLUDE_KEY = "$include";
exports.MAX_INCLUDE_DEPTH = 10;
exports.MAX_INCLUDE_FILE_BYTES = 2 * 1024 * 1024;
// ============================================================================
// Errors
// ============================================================================
class ConfigIncludeError extends Error {
    constructor(message, includePath, cause) {
        super(message);
        this.includePath = includePath;
        this.cause = cause;
        this.name = "ConfigIncludeError";
    }
}
exports.ConfigIncludeError = ConfigIncludeError;
class CircularIncludeError extends ConfigIncludeError {
    constructor(chain) {
        super(`Circular include detected: ${chain.join(" -> ")}`, chain[chain.length - 1]);
        this.chain = chain;
        this.name = "CircularIncludeError";
    }
}
exports.CircularIncludeError = CircularIncludeError;
// ============================================================================
// Utilities
// ============================================================================
/** Deep merge: arrays concatenate, objects merge recursively, primitives: source wins */
function deepMerge(target, source) {
    if (Array.isArray(target) && Array.isArray(source)) {
        return [...target, ...source];
    }
    if ((0, utils_js_1.isPlainObject)(target) && (0, utils_js_1.isPlainObject)(source)) {
        const result = { ...target };
        for (const key of Object.keys(source)) {
            if ((0, prototype_keys_js_1.isBlockedObjectKey)(key)) {
                continue;
            }
            result[key] = key in result ? deepMerge(result[key], source[key]) : source[key];
        }
        return result;
    }
    return source;
}
// ============================================================================
// Include Resolver Class
// ============================================================================
class IncludeProcessor {
    constructor(basePath, resolver, rootDir) {
        this.basePath = basePath;
        this.resolver = resolver;
        this.visited = new Set();
        this.depth = 0;
        this.visited.add(node_path_1.default.normalize(basePath));
        this.rootDir = node_path_1.default.normalize(rootDir ?? node_path_1.default.dirname(basePath));
        this.rootRealDir = node_path_1.default.normalize(safeRealpath(this.rootDir));
    }
    process(obj) {
        if (Array.isArray(obj)) {
            return obj.map((item) => this.process(item));
        }
        if (!(0, utils_js_1.isPlainObject)(obj)) {
            return obj;
        }
        if (!(exports.INCLUDE_KEY in obj)) {
            return this.processObject(obj);
        }
        return this.processInclude(obj);
    }
    processObject(obj) {
        const result = {};
        for (const [key, value] of Object.entries(obj)) {
            result[key] = this.process(value);
        }
        return result;
    }
    processInclude(obj) {
        const includeValue = obj[exports.INCLUDE_KEY];
        const otherKeys = Object.keys(obj).filter((k) => k !== exports.INCLUDE_KEY);
        const included = this.resolveInclude(includeValue);
        if (otherKeys.length === 0) {
            return included;
        }
        if (!(0, utils_js_1.isPlainObject)(included)) {
            throw new ConfigIncludeError("Sibling keys require included content to be an object", typeof includeValue === "string" ? includeValue : exports.INCLUDE_KEY);
        }
        // Merge included content with sibling keys
        const rest = {};
        for (const key of otherKeys) {
            rest[key] = this.process(obj[key]);
        }
        return deepMerge(included, rest);
    }
    resolveInclude(value) {
        if (typeof value === "string") {
            return this.loadFile(value);
        }
        if (Array.isArray(value)) {
            return value.reduce((merged, item) => {
                if (typeof item !== "string") {
                    throw new ConfigIncludeError(`Invalid $include array item: expected string, got ${typeof item}`, String(item));
                }
                return deepMerge(merged, this.loadFile(item));
            }, {});
        }
        throw new ConfigIncludeError(`Invalid $include value: expected string or array of strings, got ${typeof value}`, String(value));
    }
    loadFile(includePath) {
        const resolvedPath = this.resolvePath(includePath);
        this.checkCircular(resolvedPath);
        this.checkDepth(includePath);
        const raw = this.readFile(includePath, resolvedPath);
        const parsed = this.parseFile(includePath, resolvedPath, raw);
        return this.processNested(resolvedPath, parsed);
    }
    resolvePath(includePath) {
        const configDir = node_path_1.default.dirname(this.basePath);
        const resolved = node_path_1.default.isAbsolute(includePath)
            ? includePath
            : node_path_1.default.resolve(configDir, includePath);
        const normalized = node_path_1.default.normalize(resolved);
        // SECURITY: Reject paths outside top-level config directory (CWE-22: Path Traversal)
        if (!(0, scan_paths_js_1.isPathInside)(this.rootDir, normalized)) {
            throw new ConfigIncludeError(`Include path escapes config directory: ${includePath} (root: ${this.rootDir})`, includePath);
        }
        // SECURITY: Resolve symlinks and re-validate to prevent symlink bypass
        try {
            const real = node_fs_1.default.realpathSync(normalized);
            if (!(0, scan_paths_js_1.isPathInside)(this.rootRealDir, real)) {
                throw new ConfigIncludeError(`Include path resolves outside config directory (symlink): ${includePath} (root: ${this.rootDir})`, includePath);
            }
        }
        catch (err) {
            if (err instanceof ConfigIncludeError) {
                throw err;
            }
            // File doesn't exist yet - normalized path check above is sufficient
        }
        return normalized;
    }
    checkCircular(resolvedPath) {
        if (this.visited.has(resolvedPath)) {
            throw new CircularIncludeError([...this.visited, resolvedPath]);
        }
    }
    checkDepth(includePath) {
        if (this.depth >= exports.MAX_INCLUDE_DEPTH) {
            throw new ConfigIncludeError(`Maximum include depth (${exports.MAX_INCLUDE_DEPTH}) exceeded at: ${includePath}`, includePath);
        }
    }
    readFile(includePath, resolvedPath) {
        try {
            if (this.resolver.readFileWithGuards) {
                return this.resolver.readFileWithGuards({
                    includePath,
                    resolvedPath,
                    rootRealDir: this.rootRealDir,
                });
            }
            return this.resolver.readFile(resolvedPath);
        }
        catch (err) {
            if (err instanceof ConfigIncludeError) {
                throw err;
            }
            throw new ConfigIncludeError(`Failed to read include file: ${includePath} (resolved: ${resolvedPath})`, includePath, err instanceof Error ? err : undefined);
        }
    }
    parseFile(includePath, resolvedPath, raw) {
        try {
            return this.resolver.parseJson(raw);
        }
        catch (err) {
            throw new ConfigIncludeError(`Failed to parse include file: ${includePath} (resolved: ${resolvedPath})`, includePath, err instanceof Error ? err : undefined);
        }
    }
    processNested(resolvedPath, parsed) {
        const nested = new IncludeProcessor(resolvedPath, this.resolver, this.rootDir);
        nested.visited = new Set([...this.visited, resolvedPath]);
        nested.depth = this.depth + 1;
        return nested.process(parsed);
    }
}
function safeRealpath(target) {
    try {
        return node_fs_1.default.realpathSync(target);
    }
    catch {
        return target;
    }
}
function readConfigIncludeFileWithGuards(params) {
    const ioFs = params.ioFs ?? node_fs_1.default;
    const maxBytes = params.maxBytes ?? exports.MAX_INCLUDE_FILE_BYTES;
    if (!(0, boundary_file_read_js_1.canUseBoundaryFileOpen)(ioFs)) {
        return ioFs.readFileSync(params.resolvedPath, "utf-8");
    }
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath: params.resolvedPath,
        rootPath: params.rootRealDir,
        rootRealPath: params.rootRealDir,
        boundaryLabel: "config directory",
        skipLexicalRootCheck: true,
        maxBytes,
        ioFs,
    });
    if (!opened.ok) {
        if (opened.reason === "validation") {
            throw new ConfigIncludeError(`Include file failed security checks (regular file, max ${maxBytes} bytes, no hardlinks): ${params.includePath}`, params.includePath);
        }
        throw new ConfigIncludeError(`Failed to read include file: ${params.includePath} (resolved: ${params.resolvedPath})`, params.includePath, opened.error instanceof Error ? opened.error : undefined);
    }
    try {
        return ioFs.readFileSync(opened.fd, "utf-8");
    }
    finally {
        ioFs.closeSync(opened.fd);
    }
}
// ============================================================================
// Public API
// ============================================================================
const defaultResolver = {
    readFile: (p) => node_fs_1.default.readFileSync(p, "utf-8"),
    readFileWithGuards: ({ includePath, resolvedPath, rootRealDir }) => readConfigIncludeFileWithGuards({ includePath, resolvedPath, rootRealDir }),
    parseJson: (raw) => json5_1.default.parse(raw),
};
/**
 * Resolves all $include directives in a parsed config object.
 */
function resolveConfigIncludes(obj, configPath, resolver = defaultResolver) {
    return new IncludeProcessor(configPath, resolver).process(obj);
}
