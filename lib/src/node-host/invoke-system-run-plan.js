"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMutableFileOperandSnapshotSync = resolveMutableFileOperandSnapshotSync;
exports.revalidateApprovedCwdSnapshot = revalidateApprovedCwdSnapshot;
exports.revalidateApprovedMutableFileOperand = revalidateApprovedMutableFileOperand;
exports.hardenApprovedExecutionPaths = hardenApprovedExecutionPaths;
exports.buildSystemRunApprovalPlan = buildSystemRunApprovalPlan;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const exec_command_resolution_js_1 = require("../infra/exec-command-resolution.js");
const exec_safe_bin_runtime_policy_js_1 = require("../infra/exec-safe-bin-runtime-policy.js");
const exec_wrapper_resolution_js_1 = require("../infra/exec-wrapper-resolution.js");
const file_identity_js_1 = require("../infra/file-identity.js");
const shell_inline_command_js_1 = require("../infra/shell-inline-command.js");
const system_run_command_js_1 = require("../infra/system-run-command.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const shell_argv_js_1 = require("../utils/shell-argv.js");
const MUTABLE_ARGV1_INTERPRETER_PATTERNS = [
    /^(?:node|nodejs)$/,
    /^perl$/,
    /^php$/,
    /^python(?:\d+(?:\.\d+)*)?$/,
    /^ruby$/,
];
const GENERIC_MUTABLE_SCRIPT_RUNNERS = new Set([
    "esno",
    "jiti",
    "ts-node",
    "ts-node-esm",
    "tsx",
    "vite-node",
]);
const OPAQUE_MUTABLE_SCRIPT_RUNNERS = new Set(["busybox", "toybox"]);
const BUN_SUBCOMMANDS = new Set([
    "add",
    "audit",
    "completions",
    "create",
    "exec",
    "help",
    "init",
    "install",
    "link",
    "outdated",
    "patch",
    "pm",
    "publish",
    "remove",
    "repl",
    "run",
    "test",
    "unlink",
    "update",
    "upgrade",
    "x",
]);
const BUN_OPTIONS_WITH_VALUE = new Set([
    "--backend",
    "--bunfig",
    "--conditions",
    "--config",
    "--console-depth",
    "--cwd",
    "--define",
    "--elide-lines",
    "--env-file",
    "--extension-order",
    "--filter",
    "--hot",
    "--inspect",
    "--inspect-brk",
    "--inspect-wait",
    "--install",
    "--jsx-factory",
    "--jsx-fragment",
    "--jsx-import-source",
    "--loader",
    "--origin",
    "--port",
    "--preload",
    "--smol",
    "--tsconfig-override",
    "-c",
    "-e",
    "-p",
    "-r",
]);
const DENO_RUN_OPTIONS_WITH_VALUE = new Set([
    "--cached-only",
    "--cert",
    "--config",
    "--env-file",
    "--ext",
    "--harmony-import-attributes",
    "--import-map",
    "--inspect",
    "--inspect-brk",
    "--inspect-wait",
    "--location",
    "--log-level",
    "--lock",
    "--node-modules-dir",
    "--no-check",
    "--preload",
    "--reload",
    "--seed",
    "--strace-ops",
    "--unstable-bare-node-builtins",
    "--v8-flags",
    "--watch",
    "--watch-exclude",
    "-L",
]);
const NODE_OPTIONS_WITH_FILE_VALUE = new Set([
    "-r",
    "--experimental-loader",
    "--import",
    "--loader",
    "--require",
]);
const RUBY_UNSAFE_APPROVAL_FLAGS = new Set(["-I", "-r", "--require"]);
const PERL_UNSAFE_APPROVAL_FLAGS = new Set(["-I", "-M", "-m"]);
function normalizeOptionFlag(token) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(token.split("=", 1)[0]);
}
function readTrimmedArgToken(argv, index) {
    return (0, string_coerce_js_1.normalizeNullableString)(argv[index]) ?? "";
}
const POSIX_SHELL_OPTIONS_WITH_VALUE = new Set([
    "--init-file",
    "--rcfile",
    "--startup-script",
    "-o",
]);
const NPM_EXEC_OPTIONS_WITH_VALUE = new Set([
    "--cache",
    "--package",
    "--prefix",
    "--script-shell",
    "--userconfig",
    "--workspace",
    "-p",
    "-w",
]);
const NPM_EXEC_FLAG_OPTIONS = new Set([
    "--no",
    "--quiet",
    "--ws",
    "--workspaces",
    "--yes",
    "-q",
    "-y",
]);
const PNPM_OPTIONS_WITH_VALUE = new Set([
    "--config",
    "--dir",
    "--filter",
    "--reporter",
    "--stream",
    "--test-pattern",
    "--workspace-concurrency",
    "-C",
]);
const PNPM_FLAG_OPTIONS = new Set([
    "--aggregate-output",
    "--color",
    "--parallel",
    "--recursive",
    "--silent",
    "--workspace-root",
    "-r",
    "-s",
    "-w",
]);
const PNPM_DLX_OPTIONS_WITH_VALUE = new Set(["--allow-build", "--package", "-p"]);
function pathComponentsFromRootSync(targetPath) {
    const absolute = node_path_1.default.resolve(targetPath);
    const parts = [];
    let cursor = absolute;
    while (true) {
        parts.unshift(cursor);
        const parent = node_path_1.default.dirname(cursor);
        if (parent === cursor) {
            return parts;
        }
        cursor = parent;
    }
}
function isOwnedByCurrentProcessSync(candidate) {
    if (process.platform === "win32" || typeof process.getuid !== "function") {
        return false;
    }
    try {
        return node_fs_1.default.statSync(candidate).uid === process.getuid();
    }
    catch {
        return false;
    }
}
function isMutableByCurrentProcessSync(candidate) {
    try {
        node_fs_1.default.accessSync(candidate, node_fs_1.default.constants.W_OK);
        return true;
    }
    catch {
        return isOwnedByCurrentProcessSync(candidate);
    }
}
function hasMutableSymlinkPathComponentSync(targetPath) {
    for (const component of pathComponentsFromRootSync(targetPath)) {
        try {
            if (!node_fs_1.default.lstatSync(component).isSymbolicLink()) {
                continue;
            }
            const parentDir = node_path_1.default.dirname(component);
            if (isMutableByCurrentProcessSync(parentDir)) {
                return true;
            }
        }
        catch {
            return true;
        }
    }
    return false;
}
function pathLooksMutableForShellPayloadSync(targetPath) {
    if (isMutableByCurrentProcessSync(targetPath) ||
        isMutableByCurrentProcessSync(node_path_1.default.dirname(targetPath)) ||
        hasMutableSymlinkPathComponentSync(targetPath)) {
        return true;
    }
    let realPath;
    try {
        realPath = node_fs_1.default.realpathSync(targetPath);
    }
    catch {
        return true;
    }
    return (isMutableByCurrentProcessSync(realPath) ||
        isMutableByCurrentProcessSync(node_path_1.default.dirname(realPath)) ||
        hasMutableSymlinkPathComponentSync(realPath));
}
function shouldPinExecutableForApproval(params) {
    if (params.shellCommand !== null) {
        return false;
    }
    return (params.wrapperChain?.length ?? 0) === 0;
}
function hashFileContentsSync(filePath) {
    return node_crypto_1.default.createHash("sha256").update(node_fs_1.default.readFileSync(filePath)).digest("hex");
}
function looksLikePathToken(token) {
    return (token.startsWith(".") ||
        token.startsWith("/") ||
        token.startsWith("\\") ||
        token.includes("/") ||
        token.includes("\\") ||
        node_path_1.default.extname(token).length > 0);
}
function resolvesToExistingFileSync(rawOperand, cwd) {
    if (!rawOperand) {
        return false;
    }
    try {
        return node_fs_1.default.statSync(node_path_1.default.resolve(cwd ?? process.cwd(), rawOperand)).isFile();
    }
    catch {
        return false;
    }
}
function isKnownBinaryExecutableHeader(buffer) {
    if (buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46]))) {
        return true;
    }
    if (buffer.length >= 4 &&
        (buffer.subarray(0, 4).equals(Buffer.from([0xfe, 0xed, 0xfa, 0xce])) ||
            buffer.subarray(0, 4).equals(Buffer.from([0xce, 0xfa, 0xed, 0xfe])) ||
            buffer.subarray(0, 4).equals(Buffer.from([0xfe, 0xed, 0xfa, 0xcf])) ||
            buffer.subarray(0, 4).equals(Buffer.from([0xcf, 0xfa, 0xed, 0xfe])) ||
            buffer.subarray(0, 4).equals(Buffer.from([0xca, 0xfe, 0xba, 0xbe])) ||
            buffer.subarray(0, 4).equals(Buffer.from([0xbe, 0xba, 0xfe, 0xca])) ||
            buffer.subarray(0, 4).equals(Buffer.from([0xca, 0xfe, 0xba, 0xbf])) ||
            buffer.subarray(0, 4).equals(Buffer.from([0xbf, 0xba, 0xfe, 0xca])))) {
        return true;
    }
    if (buffer.length < 0x40 || !buffer.subarray(0, 2).equals(Buffer.from([0x4d, 0x5a]))) {
        return false;
    }
    const peOffset = buffer.readUInt32LE(0x3c);
    return (peOffset >= 0 &&
        peOffset <= buffer.length - 4 &&
        buffer.subarray(peOffset, peOffset + 4).equals(Buffer.from([0x50, 0x45, 0x00, 0x00])));
}
function isLikelyScriptLikePathSync(targetPath) {
    let stat;
    try {
        stat = node_fs_1.default.statSync(targetPath);
    }
    catch {
        return true;
    }
    if (!stat.isFile()) {
        return true;
    }
    let header;
    try {
        const fd = node_fs_1.default.openSync(targetPath, "r");
        try {
            header = Buffer.alloc(1024);
            const bytesRead = node_fs_1.default.readSync(fd, header, 0, header.length, 0);
            header = header.subarray(0, bytesRead);
        }
        finally {
            node_fs_1.default.closeSync(fd);
        }
    }
    catch {
        return true;
    }
    if (header.length === 0) {
        return true;
    }
    if (header.subarray(0, 2).equals(Buffer.from("#!"))) {
        return true;
    }
    if (isKnownBinaryExecutableHeader(header)) {
        return false;
    }
    return true;
}
function unwrapArgvForMutableOperand(argv) {
    let current = argv;
    let baseIndex = 0;
    let opaqueMultiplexerSeen = false;
    while (true) {
        const dispatchUnwrap = (0, exec_wrapper_resolution_js_1.unwrapKnownDispatchWrapperInvocation)(current);
        if (dispatchUnwrap.kind === "unwrapped") {
            baseIndex += current.length - dispatchUnwrap.argv.length;
            current = dispatchUnwrap.argv;
            continue;
        }
        const shellMultiplexerUnwrap = (0, exec_wrapper_resolution_js_1.unwrapKnownShellMultiplexerInvocation)(current);
        if (shellMultiplexerUnwrap.kind === "unwrapped") {
            if (OPAQUE_MUTABLE_SCRIPT_RUNNERS.has(shellMultiplexerUnwrap.wrapper)) {
                opaqueMultiplexerSeen = true;
            }
            baseIndex += current.length - shellMultiplexerUnwrap.argv.length;
            current = shellMultiplexerUnwrap.argv;
            continue;
        }
        const packageManagerUnwrap = unwrapKnownPackageManagerExecInvocation(current);
        if (packageManagerUnwrap) {
            baseIndex += current.length - packageManagerUnwrap.length;
            current = packageManagerUnwrap;
            continue;
        }
        return { argv: current, baseIndex, opaqueMultiplexerSeen };
    }
}
function unwrapKnownPackageManagerExecInvocation(argv) {
    const executable = normalizePackageManagerExecToken(argv[0] ?? "");
    switch (executable) {
        case "npm":
            return unwrapNpmExecInvocation(argv);
        case "npx":
        case "bunx":
            return unwrapDirectPackageExecInvocation(argv);
        case "pnpm":
            return unwrapPnpmExecInvocation(argv);
        default:
            return null;
    }
}
function normalizePackageManagerExecToken(token) {
    const normalized = (0, exec_wrapper_resolution_js_1.normalizeExecutableToken)(token);
    if (!normalized) {
        return normalized;
    }
    // Approval binding only promises best-effort recovery of the effective runtime
    // command for common package-manager shims; it is not full package-manager semantics.
    return normalized.replace(/\.(?:c|m)?js$/i, "");
}
function unwrapPnpmExecInvocation(argv) {
    let idx = 1;
    while (idx < argv.length) {
        const token = readTrimmedArgToken(argv, idx);
        if (!token) {
            idx += 1;
            continue;
        }
        if (token === "--") {
            idx += 1;
            continue;
        }
        if (!token.startsWith("-")) {
            if (token === "exec") {
                if (idx + 1 >= argv.length) {
                    return null;
                }
                const tail = argv.slice(idx + 1);
                return tail[0] === "--" ? (tail.length > 1 ? tail.slice(1) : null) : tail;
            }
            if (token === "dlx") {
                return unwrapPnpmDlxInvocation(argv.slice(idx + 1));
            }
            if (token === "node") {
                const tail = argv.slice(idx + 1);
                const normalizedTail = tail[0] === "--" ? tail.slice(1) : tail;
                return ["node", ...normalizedTail];
            }
            return null;
        }
        const flag = normalizeOptionFlag(token);
        if (PNPM_OPTIONS_WITH_VALUE.has(flag) || PNPM_DLX_OPTIONS_WITH_VALUE.has(flag)) {
            idx += token.includes("=") ? 1 : 2;
            continue;
        }
        if (PNPM_FLAG_OPTIONS.has(flag)) {
            idx += 1;
            continue;
        }
        return null;
    }
    return null;
}
function unwrapPnpmDlxInvocation(argv) {
    let idx = 0;
    while (idx < argv.length) {
        const token = readTrimmedArgToken(argv, idx);
        if (!token) {
            idx += 1;
            continue;
        }
        if (token === "--") {
            const tail = argv.slice(idx + 1);
            return tail.length > 0 ? tail : null;
        }
        if (!token.startsWith("-")) {
            // Once dlx-specific flags are stripped, the first positional token is the
            // package binary pnpm will execute inside the temporary environment.
            return argv.slice(idx);
        }
        const flag = normalizeOptionFlag(token);
        if (flag === "-c" || flag === "--shell-mode") {
            return null;
        }
        if (PNPM_OPTIONS_WITH_VALUE.has(flag) || PNPM_DLX_OPTIONS_WITH_VALUE.has(flag)) {
            idx += token.includes("=") ? 1 : 2;
            continue;
        }
        if (PNPM_FLAG_OPTIONS.has(flag)) {
            idx += 1;
            continue;
        }
        return null;
    }
    return null;
}
function unwrapDirectPackageExecInvocation(argv) {
    let idx = 1;
    while (idx < argv.length) {
        const token = readTrimmedArgToken(argv, idx);
        if (!token) {
            idx += 1;
            continue;
        }
        if (!token.startsWith("-")) {
            return argv.slice(idx);
        }
        const flag = normalizeOptionFlag(token);
        if (flag === "-c" || flag === "--call") {
            return null;
        }
        if (NPM_EXEC_OPTIONS_WITH_VALUE.has(flag)) {
            idx += token.includes("=") ? 1 : 2;
            continue;
        }
        if (NPM_EXEC_FLAG_OPTIONS.has(flag)) {
            idx += 1;
            continue;
        }
        return null;
    }
    return null;
}
function unwrapNpmExecInvocation(argv) {
    let idx = 1;
    while (idx < argv.length) {
        const token = readTrimmedArgToken(argv, idx);
        if (!token) {
            idx += 1;
            continue;
        }
        if (!token.startsWith("-")) {
            if (token !== "exec") {
                return null;
            }
            idx += 1;
            break;
        }
        if ((token === "-C" || token === "--prefix" || token === "--userconfig") &&
            !token.includes("=")) {
            idx += 2;
            continue;
        }
        idx += 1;
    }
    if (idx >= argv.length) {
        return null;
    }
    const tail = argv.slice(idx);
    if (tail[0] === "--") {
        return tail.length > 1 ? tail.slice(1) : null;
    }
    return unwrapDirectPackageExecInvocation(["npx", ...tail]);
}
function resolvePosixShellScriptOperandIndex(argv) {
    if ((0, shell_inline_command_js_1.resolveInlineCommandMatch)(argv, shell_inline_command_js_1.POSIX_INLINE_COMMAND_FLAGS, {
        allowCombinedC: true,
    }).valueTokenIndex !== null) {
        return null;
    }
    let afterDoubleDash = false;
    for (let i = 1; i < argv.length; i += 1) {
        const token = readTrimmedArgToken(argv, i);
        if (!token) {
            continue;
        }
        if (token === "-") {
            return null;
        }
        if (!afterDoubleDash && token === "--") {
            afterDoubleDash = true;
            continue;
        }
        if (!afterDoubleDash && token === "-s") {
            return null;
        }
        if (!afterDoubleDash && token.startsWith("-")) {
            const flag = normalizeOptionFlag(token);
            if (POSIX_SHELL_OPTIONS_WITH_VALUE.has(flag)) {
                if (!token.includes("=")) {
                    i += 1;
                }
                continue;
            }
            continue;
        }
        return i;
    }
    return null;
}
function resolveOptionFilteredFileOperandIndex(params) {
    let afterDoubleDash = false;
    for (let i = params.startIndex; i < params.argv.length; i += 1) {
        const token = readTrimmedArgToken(params.argv, i);
        if (!token) {
            continue;
        }
        if (afterDoubleDash) {
            return resolvesToExistingFileSync(token, params.cwd) ? i : null;
        }
        if (token === "--") {
            afterDoubleDash = true;
            continue;
        }
        if (token === "-") {
            return null;
        }
        if (token.startsWith("-")) {
            if (!token.includes("=") && params.optionsWithValue?.has(token)) {
                i += 1;
            }
            continue;
        }
        return resolvesToExistingFileSync(token, params.cwd) ? i : null;
    }
    return null;
}
function resolveOptionFilteredPositionalIndex(params) {
    let afterDoubleDash = false;
    for (let i = params.startIndex; i < params.argv.length; i += 1) {
        const token = readTrimmedArgToken(params.argv, i);
        if (!token) {
            continue;
        }
        if (afterDoubleDash) {
            return i;
        }
        if (token === "--") {
            afterDoubleDash = true;
            continue;
        }
        if (token === "-") {
            return null;
        }
        if (token.startsWith("-")) {
            if (!token.includes("=") && params.optionsWithValue?.has(token)) {
                i += 1;
            }
            continue;
        }
        return i;
    }
    return null;
}
function collectExistingFileOperandIndexes(params) {
    let afterDoubleDash = false;
    const hits = [];
    for (let i = params.startIndex; i < params.argv.length; i += 1) {
        const token = readTrimmedArgToken(params.argv, i);
        if (!token) {
            continue;
        }
        if (afterDoubleDash) {
            if (resolvesToExistingFileSync(token, params.cwd)) {
                hits.push(i);
            }
            continue;
        }
        if (token === "--") {
            afterDoubleDash = true;
            continue;
        }
        if (token === "-") {
            return { hits: [], sawOptionValueFile: false };
        }
        if (token.startsWith("-")) {
            const [flag, inlineValue] = token.split("=", 2);
            if (params.optionsWithFileValue?.has((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(flag))) {
                if (inlineValue && resolvesToExistingFileSync(inlineValue, params.cwd)) {
                    hits.push(i);
                    return { hits, sawOptionValueFile: true };
                }
                const nextToken = readTrimmedArgToken(params.argv, i + 1);
                if (!inlineValue && nextToken && resolvesToExistingFileSync(nextToken, params.cwd)) {
                    hits.push(i + 1);
                    return { hits, sawOptionValueFile: true };
                }
            }
            continue;
        }
        if (resolvesToExistingFileSync(token, params.cwd)) {
            hits.push(i);
        }
    }
    return { hits, sawOptionValueFile: false };
}
function resolveGenericInterpreterScriptOperandIndex(params) {
    const collection = collectExistingFileOperandIndexes({
        argv: params.argv,
        startIndex: 1,
        cwd: params.cwd,
        optionsWithFileValue: params.optionsWithFileValue,
    });
    if (collection.sawOptionValueFile) {
        return null;
    }
    return collection.hits.length === 1 ? collection.hits[0] : null;
}
function resolveBunScriptOperandIndex(params) {
    const directIndex = resolveOptionFilteredPositionalIndex({
        argv: params.argv,
        startIndex: 1,
        optionsWithValue: BUN_OPTIONS_WITH_VALUE,
    });
    if (directIndex === null) {
        return null;
    }
    const directToken = readTrimmedArgToken(params.argv, directIndex);
    if (directToken === "run") {
        return resolveOptionFilteredFileOperandIndex({
            argv: params.argv,
            startIndex: directIndex + 1,
            cwd: params.cwd,
            optionsWithValue: BUN_OPTIONS_WITH_VALUE,
        });
    }
    if (BUN_SUBCOMMANDS.has(directToken)) {
        return null;
    }
    if (!looksLikePathToken(directToken)) {
        return null;
    }
    return directIndex;
}
function resolveDenoRunScriptOperandIndex(params) {
    if (readTrimmedArgToken(params.argv, 1) !== "run") {
        return null;
    }
    return resolveOptionFilteredFileOperandIndex({
        argv: params.argv,
        startIndex: 2,
        cwd: params.cwd,
        optionsWithValue: DENO_RUN_OPTIONS_WITH_VALUE,
    });
}
function hasRubyUnsafeApprovalFlag(argv) {
    let afterDoubleDash = false;
    for (let i = 1; i < argv.length; i += 1) {
        const token = readTrimmedArgToken(argv, i);
        if (!token) {
            continue;
        }
        if (afterDoubleDash) {
            return false;
        }
        if (token === "--") {
            afterDoubleDash = true;
            continue;
        }
        if (token === "-I" || token === "-r") {
            return true;
        }
        if (token.startsWith("-I") || token.startsWith("-r")) {
            return true;
        }
        if (RUBY_UNSAFE_APPROVAL_FLAGS.has((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(token))) {
            return true;
        }
    }
    return false;
}
function hasPerlUnsafeApprovalFlag(argv) {
    let afterDoubleDash = false;
    for (let i = 1; i < argv.length; i += 1) {
        const token = readTrimmedArgToken(argv, i);
        if (!token) {
            continue;
        }
        if (afterDoubleDash) {
            return false;
        }
        if (token === "--") {
            afterDoubleDash = true;
            continue;
        }
        if (token === "-I" || token === "-M" || token === "-m") {
            return true;
        }
        if (token.startsWith("-I") || token.startsWith("-M") || token.startsWith("-m")) {
            return true;
        }
        if (PERL_UNSAFE_APPROVAL_FLAGS.has(token)) {
            return true;
        }
    }
    return false;
}
function isMutableScriptRunner(executable) {
    return (GENERIC_MUTABLE_SCRIPT_RUNNERS.has(executable) ||
        OPAQUE_MUTABLE_SCRIPT_RUNNERS.has(executable) ||
        (0, exec_safe_bin_runtime_policy_js_1.isInterpreterLikeSafeBin)(executable));
}
function resolveMutableFileOperandIndex(argv, cwd) {
    const unwrapped = unwrapArgvForMutableOperand(argv);
    const executable = (0, exec_wrapper_resolution_js_1.normalizeExecutableToken)(unwrapped.argv[0] ?? "");
    if (!executable) {
        return null;
    }
    if (unwrapped.opaqueMultiplexerSeen || OPAQUE_MUTABLE_SCRIPT_RUNNERS.has(executable)) {
        return null;
    }
    if (exec_wrapper_resolution_js_1.POSIX_SHELL_WRAPPERS.has(executable)) {
        const shellIndex = resolvePosixShellScriptOperandIndex(unwrapped.argv);
        return shellIndex === null ? null : unwrapped.baseIndex + shellIndex;
    }
    if (MUTABLE_ARGV1_INTERPRETER_PATTERNS.some((pattern) => pattern.test(executable))) {
        const operand = readTrimmedArgToken(unwrapped.argv, 1);
        if (operand && operand !== "-" && !operand.startsWith("-")) {
            return unwrapped.baseIndex + 1;
        }
    }
    if (executable === "bun") {
        const bunIndex = resolveBunScriptOperandIndex({
            argv: unwrapped.argv,
            cwd,
        });
        if (bunIndex !== null) {
            return unwrapped.baseIndex + bunIndex;
        }
    }
    if (executable === "deno") {
        const denoIndex = resolveDenoRunScriptOperandIndex({
            argv: unwrapped.argv,
            cwd,
        });
        if (denoIndex !== null) {
            return unwrapped.baseIndex + denoIndex;
        }
    }
    if (executable === "ruby" && hasRubyUnsafeApprovalFlag(unwrapped.argv)) {
        return null;
    }
    if (executable === "perl" && hasPerlUnsafeApprovalFlag(unwrapped.argv)) {
        return null;
    }
    if (!isMutableScriptRunner(executable)) {
        return null;
    }
    const genericIndex = resolveGenericInterpreterScriptOperandIndex({
        argv: unwrapped.argv,
        cwd,
        optionsWithFileValue: executable === "node" || executable === "nodejs" ? NODE_OPTIONS_WITH_FILE_VALUE : undefined,
    });
    return genericIndex === null ? null : unwrapped.baseIndex + genericIndex;
}
function shellPayloadNeedsStableBinding(shellCommand, cwd) {
    const argv = (0, shell_argv_js_1.splitShellArgs)(shellCommand);
    if (!argv || argv.length === 0) {
        return false;
    }
    const snapshot = resolveMutableFileOperandSnapshotSync({
        argv,
        cwd,
        shellCommand: null,
    });
    if (!snapshot.ok) {
        return true;
    }
    if (snapshot.snapshot) {
        return true;
    }
    const firstToken = readTrimmedArgToken(argv, 0);
    if (!resolvesToExistingFileSync(firstToken, cwd)) {
        return false;
    }
    if (!node_path_1.default.isAbsolute(firstToken)) {
        return true;
    }
    const resolvedPath = node_path_1.default.resolve(cwd ?? process.cwd(), firstToken);
    if (pathLooksMutableForShellPayloadSync(resolvedPath)) {
        return true;
    }
    return isLikelyScriptLikePathSync(resolvedPath);
}
function requiresStableInterpreterApprovalBindingWithShellCommand(params) {
    const unwrapped = unwrapArgvForMutableOperand(params.argv);
    if (unwrapped.opaqueMultiplexerSeen) {
        return true;
    }
    if (params.shellCommand !== null) {
        return shellPayloadNeedsStableBinding(params.shellCommand, params.cwd);
    }
    if (pnpmDlxInvocationNeedsFailClosedBinding(params.argv, params.cwd)) {
        return true;
    }
    const executable = (0, exec_wrapper_resolution_js_1.normalizeExecutableToken)(unwrapped.argv[0] ?? "");
    if (!executable) {
        return false;
    }
    if (exec_wrapper_resolution_js_1.POSIX_SHELL_WRAPPERS.has(executable)) {
        return false;
    }
    return isMutableScriptRunner(executable);
}
function pnpmDlxInvocationNeedsFailClosedBinding(argv, cwd) {
    if (normalizePackageManagerExecToken(argv[0] ?? "") !== "pnpm") {
        return false;
    }
    let idx = 1;
    while (idx < argv.length) {
        const token = readTrimmedArgToken(argv, idx);
        if (!token) {
            idx += 1;
            continue;
        }
        if (token === "--") {
            idx += 1;
            continue;
        }
        if (!token.startsWith("-")) {
            if (token !== "dlx") {
                return false;
            }
            return pnpmDlxTailNeedsFailClosedBinding(argv.slice(idx + 1), cwd);
        }
        const flag = normalizeOptionFlag(token);
        if (PNPM_OPTIONS_WITH_VALUE.has(flag) || PNPM_DLX_OPTIONS_WITH_VALUE.has(flag)) {
            idx += token.includes("=") ? 1 : 2;
            continue;
        }
        if (PNPM_FLAG_OPTIONS.has(flag)) {
            idx += 1;
            continue;
        }
        return true;
    }
    return false;
}
function pnpmDlxTailNeedsFailClosedBinding(argv, cwd) {
    let idx = 0;
    while (idx < argv.length) {
        const token = readTrimmedArgToken(argv, idx);
        if (!token) {
            idx += 1;
            continue;
        }
        if (token === "--") {
            return pnpmDlxTailMayNeedStableBinding(argv.slice(idx + 1), cwd);
        }
        if (!token.startsWith("-")) {
            return pnpmDlxTailMayNeedStableBinding(argv.slice(idx), cwd);
        }
        const flag = normalizeOptionFlag(token);
        if (flag === "-c" || flag === "--shell-mode") {
            return false;
        }
        if (PNPM_OPTIONS_WITH_VALUE.has(flag) || PNPM_DLX_OPTIONS_WITH_VALUE.has(flag)) {
            idx += token.includes("=") ? 1 : 2;
            continue;
        }
        if (PNPM_FLAG_OPTIONS.has(flag)) {
            idx += 1;
            continue;
        }
        return true;
    }
    return true;
}
function pnpmDlxTailMayNeedStableBinding(argv, cwd) {
    const snapshot = resolveMutableFileOperandSnapshotSync({
        argv,
        cwd,
        shellCommand: null,
    });
    return snapshot.ok && snapshot.snapshot !== null;
}
function resolveMutableFileOperandSnapshotSync(params) {
    const argvIndex = resolveMutableFileOperandIndex(params.argv, params.cwd);
    if (argvIndex === null) {
        if (requiresStableInterpreterApprovalBindingWithShellCommand({
            argv: params.argv,
            shellCommand: params.shellCommand,
            cwd: params.cwd,
        })) {
            return {
                ok: false,
                message: "SYSTEM_RUN_DENIED: approval cannot safely bind this interpreter/runtime command",
            };
        }
        return { ok: true, snapshot: null };
    }
    const rawOperand = readTrimmedArgToken(params.argv, argvIndex);
    if (!rawOperand) {
        return {
            ok: false,
            message: "SYSTEM_RUN_DENIED: approval requires a stable script operand",
        };
    }
    const resolvedPath = node_path_1.default.resolve(params.cwd ?? process.cwd(), rawOperand);
    let realPath;
    let stat;
    try {
        realPath = node_fs_1.default.realpathSync(resolvedPath);
        stat = node_fs_1.default.statSync(realPath);
    }
    catch {
        return {
            ok: false,
            message: "SYSTEM_RUN_DENIED: approval requires an existing script operand",
        };
    }
    if (!stat.isFile()) {
        return {
            ok: false,
            message: "SYSTEM_RUN_DENIED: approval requires a file script operand",
        };
    }
    return {
        ok: true,
        snapshot: {
            argvIndex,
            path: realPath,
            sha256: hashFileContentsSync(realPath),
        },
    };
}
function resolveCanonicalApprovalCwdSync(cwd) {
    const requestedCwd = node_path_1.default.resolve(cwd);
    let cwdLstat;
    let cwdStat;
    let cwdReal;
    let cwdRealStat;
    try {
        cwdLstat = node_fs_1.default.lstatSync(requestedCwd);
        cwdStat = node_fs_1.default.statSync(requestedCwd);
        cwdReal = node_fs_1.default.realpathSync(requestedCwd);
        cwdRealStat = node_fs_1.default.statSync(cwdReal);
    }
    catch {
        return {
            ok: false,
            message: "SYSTEM_RUN_DENIED: approval requires an existing canonical cwd",
        };
    }
    if (!cwdStat.isDirectory()) {
        return {
            ok: false,
            message: "SYSTEM_RUN_DENIED: approval requires cwd to be a directory",
        };
    }
    if (hasMutableSymlinkPathComponentSync(requestedCwd)) {
        return {
            ok: false,
            message: "SYSTEM_RUN_DENIED: approval requires canonical cwd (no symlink path components)",
        };
    }
    if (cwdLstat.isSymbolicLink()) {
        return {
            ok: false,
            message: "SYSTEM_RUN_DENIED: approval requires canonical cwd (no symlink cwd)",
        };
    }
    if (!(0, file_identity_js_1.sameFileIdentity)(cwdStat, cwdLstat) ||
        !(0, file_identity_js_1.sameFileIdentity)(cwdStat, cwdRealStat) ||
        !(0, file_identity_js_1.sameFileIdentity)(cwdLstat, cwdRealStat)) {
        return {
            ok: false,
            message: "SYSTEM_RUN_DENIED: approval cwd identity mismatch",
        };
    }
    return {
        ok: true,
        snapshot: {
            cwd: cwdReal,
            stat: cwdStat,
        },
    };
}
function revalidateApprovedCwdSnapshot(params) {
    const current = resolveCanonicalApprovalCwdSync(params.snapshot.cwd);
    if (!current.ok) {
        return false;
    }
    return (0, file_identity_js_1.sameFileIdentity)(params.snapshot.stat, current.snapshot.stat);
}
function revalidateApprovedMutableFileOperand(params) {
    const operand = params.argv[params.snapshot.argvIndex]?.trim();
    if (!operand) {
        return false;
    }
    const resolvedPath = node_path_1.default.resolve(params.cwd ?? process.cwd(), operand);
    let realPath;
    try {
        realPath = node_fs_1.default.realpathSync(resolvedPath);
    }
    catch {
        return false;
    }
    if (realPath !== params.snapshot.path) {
        return false;
    }
    try {
        return hashFileContentsSync(realPath) === params.snapshot.sha256;
    }
    catch {
        return false;
    }
}
function hardenApprovedExecutionPaths(params) {
    if (!params.approvedByAsk) {
        return {
            ok: true,
            argv: params.argv,
            argvChanged: false,
            cwd: params.cwd,
            approvedCwdSnapshot: undefined,
        };
    }
    let hardenedCwd = params.cwd;
    let approvedCwdSnapshot;
    if (hardenedCwd) {
        const canonicalCwd = resolveCanonicalApprovalCwdSync(hardenedCwd);
        if (!canonicalCwd.ok) {
            return canonicalCwd;
        }
        hardenedCwd = canonicalCwd.snapshot.cwd;
        approvedCwdSnapshot = canonicalCwd.snapshot;
    }
    if (params.argv.length === 0) {
        return {
            ok: true,
            argv: params.argv,
            argvChanged: false,
            cwd: hardenedCwd,
            approvedCwdSnapshot,
        };
    }
    const resolution = (0, exec_command_resolution_js_1.resolveCommandResolutionFromArgv)(params.argv, hardenedCwd);
    if (!shouldPinExecutableForApproval({
        shellCommand: params.shellCommand,
        wrapperChain: resolution?.wrapperChain,
    })) {
        // Preserve wrapper semantics for approval-based execution. Pinning the
        // effective executable while keeping wrapper argv shape can shift positional
        // arguments and execute a different command than approved.
        return {
            ok: true,
            argv: params.argv,
            argvChanged: false,
            cwd: hardenedCwd,
            approvedCwdSnapshot,
        };
    }
    const pinnedExecutable = resolution?.execution.resolvedRealPath ?? resolution?.execution.resolvedPath;
    if (!pinnedExecutable) {
        return {
            ok: false,
            message: "SYSTEM_RUN_DENIED: approval requires a stable executable path",
        };
    }
    if (pinnedExecutable === params.argv[0]) {
        return {
            ok: true,
            argv: params.argv,
            argvChanged: false,
            cwd: hardenedCwd,
            approvedCwdSnapshot,
        };
    }
    const argv = [...params.argv];
    argv[0] = pinnedExecutable;
    return {
        ok: true,
        argv,
        argvChanged: true,
        cwd: hardenedCwd,
        approvedCwdSnapshot,
    };
}
function buildSystemRunApprovalPlan(params) {
    const command = (0, system_run_command_js_1.resolveSystemRunCommandRequest)({
        command: params.command,
        rawCommand: params.rawCommand,
    });
    if (!command.ok) {
        return { ok: false, message: command.message };
    }
    if (command.argv.length === 0) {
        return { ok: false, message: "command required" };
    }
    const hardening = hardenApprovedExecutionPaths({
        approvedByAsk: true,
        argv: command.argv,
        shellCommand: command.shellPayload,
        cwd: (0, string_coerce_js_1.normalizeNullableString)(params.cwd) ?? undefined,
    });
    if (!hardening.ok) {
        return { ok: false, message: hardening.message };
    }
    const commandText = (0, system_run_command_js_1.formatExecCommand)(hardening.argv);
    const commandPreview = command.previewText?.trim() && command.previewText.trim() !== commandText
        ? command.previewText.trim()
        : null;
    const mutableFileOperand = resolveMutableFileOperandSnapshotSync({
        argv: hardening.argv,
        cwd: hardening.cwd,
        shellCommand: command.shellPayload,
    });
    if (!mutableFileOperand.ok) {
        return { ok: false, message: mutableFileOperand.message };
    }
    return {
        ok: true,
        plan: {
            argv: hardening.argv,
            cwd: hardening.cwd ?? null,
            commandText,
            commandPreview,
            agentId: (0, string_coerce_js_1.normalizeNullableString)(params.agentId),
            sessionKey: (0, string_coerce_js_1.normalizeNullableString)(params.sessionKey),
            mutableFileOperand: mutableFileOperand.snapshot ?? undefined,
        },
    };
}
