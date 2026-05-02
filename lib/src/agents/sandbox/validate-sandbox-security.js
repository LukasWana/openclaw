"use strict";
/**
 * Sandbox security validation — blocks dangerous Docker configurations.
 *
 * Threat model: local-trusted config, but protect against foot-guns and config injection.
 * Enforced at runtime when creating sandbox containers.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BLOCKED_HOST_PATHS = void 0;
exports.parseBindSourcePath = parseBindSourcePath;
exports.parseBindTargetPath = parseBindTargetPath;
exports.normalizeHostPath = normalizeHostPath;
exports.getBlockedBindReason = getBlockedBindReason;
exports.getBlockedReasonForSourcePath = getBlockedReasonForSourcePath;
exports.validateBindMounts = validateBindMounts;
exports.validateNetworkMode = validateNetworkMode;
exports.validateSeccompProfile = validateSeccompProfile;
exports.validateApparmorProfile = validateApparmorProfile;
exports.validateSandboxSecurity = validateSandboxSecurity;
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const home_dir_js_1 = require("../../infra/home-dir.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const bind_spec_js_1 = require("./bind-spec.js");
const constants_js_1 = require("./constants.js");
const host_paths_js_1 = require("./host-paths.js");
const network_mode_js_1 = require("./network-mode.js");
// Targeted denylist: host paths that should never be exposed inside sandbox containers.
// Exported for reuse in security audit collectors.
exports.BLOCKED_HOST_PATHS = [
    "/etc",
    "/private/etc",
    "/proc",
    "/sys",
    "/dev",
    "/root",
    "/boot",
    // Directories that commonly contain (or alias) the Docker socket.
    "/run",
    "/var/run",
    "/private/var/run",
    "/var/run/docker.sock",
    "/private/var/run/docker.sock",
    "/run/docker.sock",
];
const BLOCKED_HOME_SUBPATHS = [
    ".aws",
    ".cargo",
    ".config",
    ".docker",
    ".gnupg",
    ".netrc",
    ".npm",
    ".ssh",
];
const BLOCKED_SECCOMP_PROFILES = new Set(["unconfined"]);
const BLOCKED_APPARMOR_PROFILES = new Set(["unconfined"]);
const RESERVED_CONTAINER_TARGET_PATHS = ["/workspace", constants_js_1.SANDBOX_AGENT_WORKSPACE_MOUNT];
function parseBindSpec(bind) {
    const trimmed = bind.trim();
    const parsed = (0, bind_spec_js_1.splitSandboxBindSpec)(trimmed);
    if (!parsed) {
        return { source: trimmed, target: "" };
    }
    return { source: parsed.host, target: parsed.container };
}
/**
 * Parse the host/source path from a Docker bind mount string.
 * Format: `source:target[:mode]`
 */
function parseBindSourcePath(bind) {
    return parseBindSpec(bind).source.trim();
}
function parseBindTargetPath(bind) {
    return parseBindSpec(bind).target.trim();
}
/**
 * Normalize a POSIX path: resolve `.`, `..`, collapse `//`, strip trailing `/`.
 */
function normalizeHostPath(raw) {
    return (0, host_paths_js_1.normalizeSandboxHostPath)(raw);
}
/**
 * String-only blocked-path check (no filesystem I/O).
 * Blocks:
 * - binds that target blocked paths (equal or under)
 * - binds that cover the system root (mounting "/" is never safe)
 * - non-absolute source paths (relative / volume names) because they are hard to validate safely
 */
function getBlockedBindReason(bind) {
    const sourceRaw = parseBindSourcePath(bind);
    if (!sourceRaw.startsWith("/")) {
        return { kind: "non_absolute", sourcePath: sourceRaw };
    }
    const normalized = normalizeHostPath(sourceRaw);
    const blockedHostPaths = getBlockedHostPaths();
    const directReason = getBlockedReasonForSourcePath(normalized, blockedHostPaths);
    if (directReason) {
        return directReason;
    }
    const canonical = (0, host_paths_js_1.resolveSandboxHostPathViaExistingAncestor)(normalized);
    if (canonical !== normalized) {
        return getBlockedReasonForSourcePath(canonical, blockedHostPaths);
    }
    return null;
}
function getBlockedReasonForSourcePath(sourceNormalized, blockedHostPaths) {
    if (sourceNormalized === "/") {
        return { kind: "covers", blockedPath: "/" };
    }
    for (const blocked of blockedHostPaths) {
        if (sourceNormalized === blocked || sourceNormalized.startsWith(blocked + "/")) {
            return { kind: "targets", blockedPath: blocked };
        }
    }
    return null;
}
function getBlockedHostPaths() {
    const blocked = new Set(exports.BLOCKED_HOST_PATHS.map(normalizeHostPath));
    for (const home of getBlockedHomeRoots()) {
        for (const suffix of BLOCKED_HOME_SUBPATHS) {
            blocked.add(normalizeHostPath(node_path_1.default.posix.join(home, suffix)));
        }
    }
    return [...blocked];
}
function getBlockedHomeRoots() {
    const roots = new Set();
    for (const candidate of [
        (0, home_dir_js_1.resolveRequiredHomeDir)(process.env, node_os_1.default.homedir),
        (0, home_dir_js_1.resolveRequiredOsHomeDir)(process.env, node_os_1.default.homedir),
    ]) {
        const normalized = normalizeHostPath(candidate);
        if (normalized !== "/") {
            roots.add(normalized);
        }
        const canonical = (0, host_paths_js_1.resolveSandboxHostPathViaExistingAncestor)(normalized);
        if (canonical !== "/") {
            roots.add(canonical);
        }
    }
    return [...roots];
}
function normalizeAllowedRoots(roots) {
    if (!roots?.length) {
        return [];
    }
    const normalized = roots
        .map((entry) => entry.trim())
        .filter((entry) => entry.startsWith("/"))
        .map(normalizeHostPath);
    const expanded = new Set();
    for (const root of normalized) {
        expanded.add(root);
        const real = (0, host_paths_js_1.resolveSandboxHostPathViaExistingAncestor)(root);
        if (real !== root) {
            expanded.add(real);
        }
    }
    return [...expanded];
}
function isPathInsidePosix(root, target) {
    if (root === "/") {
        return true;
    }
    return target === root || target.startsWith(`${root}/`);
}
function getOutsideAllowedRootsReason(sourceNormalized, allowedRoots) {
    if (allowedRoots.length === 0) {
        return null;
    }
    for (const root of allowedRoots) {
        if (isPathInsidePosix(root, sourceNormalized)) {
            return null;
        }
    }
    return {
        kind: "outside_allowed_roots",
        sourcePath: sourceNormalized,
        allowedRoots,
    };
}
function getReservedTargetReason(bind) {
    const targetRaw = parseBindTargetPath(bind);
    if (!targetRaw || !targetRaw.startsWith("/")) {
        return null;
    }
    const target = normalizeHostPath(targetRaw);
    for (const reserved of RESERVED_CONTAINER_TARGET_PATHS) {
        if (isPathInsidePosix(reserved, target)) {
            return {
                kind: "reserved_target",
                targetPath: target,
                reservedPath: reserved,
            };
        }
    }
    return null;
}
function enforceSourcePathPolicy(params) {
    const blockedReason = getBlockedReasonForSourcePath(params.sourcePath, params.blockedHostPaths);
    if (blockedReason) {
        throw formatBindBlockedError({ bind: params.bind, reason: blockedReason });
    }
    if (params.allowSourcesOutsideAllowedRoots) {
        return;
    }
    const allowedReason = getOutsideAllowedRootsReason(params.sourcePath, params.allowedRoots);
    if (allowedReason) {
        throw formatBindBlockedError({ bind: params.bind, reason: allowedReason });
    }
}
function formatBindBlockedError(params) {
    if (params.reason.kind === "non_absolute") {
        return new Error(`Sandbox security: bind mount "${params.bind}" uses a non-absolute source path ` +
            `"${params.reason.sourcePath}". Only absolute POSIX paths are supported for sandbox binds.`);
    }
    if (params.reason.kind === "outside_allowed_roots") {
        return new Error(`Sandbox security: bind mount "${params.bind}" source "${params.reason.sourcePath}" is outside allowed roots ` +
            `(${params.reason.allowedRoots.join(", ")}). Use a dangerous override only when you fully trust this runtime.`);
    }
    if (params.reason.kind === "reserved_target") {
        return new Error(`Sandbox security: bind mount "${params.bind}" targets reserved container path "${params.reason.reservedPath}" ` +
            `(resolved target: "${params.reason.targetPath}"). This can shadow OpenClaw sandbox mounts. ` +
            "Use a dangerous override only when you fully trust this runtime.");
    }
    const verb = params.reason.kind === "covers" ? "covers" : "targets";
    return new Error(`Sandbox security: bind mount "${params.bind}" ${verb} blocked path "${params.reason.blockedPath}". ` +
        "Mounting system directories, credential paths, or Docker socket paths into sandbox containers is not allowed. " +
        "Use project-specific paths instead (e.g. /home/user/myproject).");
}
/**
 * Validate bind mounts — throws if any source path is dangerous.
 * Includes a symlink/realpath pass via existing ancestors so non-existent leaf
 * paths cannot bypass source-root and blocked-path checks.
 */
function validateBindMounts(binds, options) {
    if (!binds?.length) {
        return;
    }
    const allowedRoots = normalizeAllowedRoots(options?.allowedSourceRoots);
    const blockedHostPaths = getBlockedHostPaths();
    for (const rawBind of binds) {
        const bind = rawBind.trim();
        if (!bind) {
            continue;
        }
        // Fast string-only check (covers .., //, ancestor/descendant logic).
        const blocked = getBlockedBindReason(bind);
        if (blocked) {
            throw formatBindBlockedError({ bind, reason: blocked });
        }
        if (!options?.allowReservedContainerTargets) {
            const reservedTarget = getReservedTargetReason(bind);
            if (reservedTarget) {
                throw formatBindBlockedError({ bind, reason: reservedTarget });
            }
        }
        const sourceRaw = parseBindSourcePath(bind);
        const sourceNormalized = normalizeHostPath(sourceRaw);
        enforceSourcePathPolicy({
            bind,
            sourcePath: sourceNormalized,
            allowedRoots,
            blockedHostPaths,
            allowSourcesOutsideAllowedRoots: options?.allowSourcesOutsideAllowedRoots === true,
        });
        // Symlink escape hardening: resolve through existing ancestors and re-check.
        const sourceCanonical = (0, host_paths_js_1.resolveSandboxHostPathViaExistingAncestor)(sourceNormalized);
        enforceSourcePathPolicy({
            bind,
            sourcePath: sourceCanonical,
            allowedRoots,
            blockedHostPaths,
            allowSourcesOutsideAllowedRoots: options?.allowSourcesOutsideAllowedRoots === true,
        });
    }
}
function validateNetworkMode(network, options) {
    const blockedReason = (0, network_mode_js_1.getBlockedNetworkModeReason)({
        network,
        allowContainerNamespaceJoin: options?.allowContainerNamespaceJoin,
    });
    if (blockedReason === "host") {
        throw new Error(`Sandbox security: network mode "${network}" is blocked. ` +
            'Network "host" mode bypasses container network isolation. ' +
            'Use "bridge" or "none" instead.');
    }
    if (blockedReason === "container_namespace_join") {
        throw new Error(`Sandbox security: network mode "${network}" is blocked by default. ` +
            'Network "container:*" joins another container namespace and bypasses sandbox network isolation. ' +
            "Use a custom bridge network, or set dangerouslyAllowContainerNamespaceJoin=true only when you fully trust this runtime.");
    }
}
function validateSeccompProfile(profile) {
    if (profile && BLOCKED_SECCOMP_PROFILES.has((0, string_coerce_js_1.normalizeOptionalLowercaseString)(profile) ?? "")) {
        throw new Error(`Sandbox security: seccomp profile "${profile}" is blocked. ` +
            "Disabling seccomp removes syscall filtering and weakens sandbox isolation. " +
            "Use a custom seccomp profile file or omit this setting.");
    }
}
function validateApparmorProfile(profile) {
    if (profile && BLOCKED_APPARMOR_PROFILES.has((0, string_coerce_js_1.normalizeOptionalLowercaseString)(profile) ?? "")) {
        throw new Error(`Sandbox security: apparmor profile "${profile}" is blocked. ` +
            "Disabling AppArmor removes mandatory access controls and weakens sandbox isolation. " +
            "Use a named AppArmor profile or omit this setting.");
    }
}
function validateSandboxSecurity(cfg) {
    validateBindMounts(cfg.binds, cfg);
    validateNetworkMode(cfg.network, {
        allowContainerNamespaceJoin: cfg.dangerouslyAllowContainerNamespaceJoin === true,
    });
    validateSeccompProfile(cfg.seccompProfile);
    validateApparmorProfile(cfg.apparmorProfile);
}
