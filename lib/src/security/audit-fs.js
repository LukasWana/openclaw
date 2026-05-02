"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.safeStat = safeStat;
exports.inspectPathPermissions = inspectPathPermissions;
exports.formatPermissionDetail = formatPermissionDetail;
exports.formatPermissionRemediation = formatPermissionRemediation;
exports.modeBits = modeBits;
exports.formatOctal = formatOctal;
exports.isWorldWritable = isWorldWritable;
exports.isGroupWritable = isGroupWritable;
exports.isWorldReadable = isWorldReadable;
exports.isGroupReadable = isGroupReadable;
const promises_1 = __importDefault(require("node:fs/promises"));
const windows_acl_js_1 = require("./windows-acl.js");
async function safeStat(targetPath) {
    try {
        const lst = await promises_1.default.lstat(targetPath);
        return {
            ok: true,
            isSymlink: lst.isSymbolicLink(),
            isDir: lst.isDirectory(),
            mode: typeof lst.mode === "number" ? lst.mode : null,
            uid: typeof lst.uid === "number" ? lst.uid : null,
            gid: typeof lst.gid === "number" ? lst.gid : null,
        };
    }
    catch (err) {
        return {
            ok: false,
            isSymlink: false,
            isDir: false,
            mode: null,
            uid: null,
            gid: null,
            error: String(err),
        };
    }
}
async function inspectPathPermissions(targetPath, opts) {
    const st = await safeStat(targetPath);
    if (!st.ok) {
        return {
            ok: false,
            isSymlink: false,
            isDir: false,
            mode: null,
            bits: null,
            source: "unknown",
            worldWritable: false,
            groupWritable: false,
            worldReadable: false,
            groupReadable: false,
            error: st.error,
        };
    }
    let effectiveMode = st.mode;
    let effectiveIsDir = st.isDir;
    if (st.isSymlink) {
        try {
            const target = await promises_1.default.stat(targetPath);
            effectiveMode = typeof target.mode === "number" ? target.mode : st.mode;
            effectiveIsDir = target.isDirectory();
        }
        catch {
            // Keep lstat-derived metadata when target lookup fails.
        }
    }
    const bits = modeBits(effectiveMode);
    const platform = opts?.platform ?? process.platform;
    if (platform === "win32") {
        const acl = await (0, windows_acl_js_1.inspectWindowsAcl)(targetPath, { env: opts?.env, exec: opts?.exec });
        if (!acl.ok) {
            return {
                ok: true,
                isSymlink: st.isSymlink,
                isDir: effectiveIsDir,
                mode: effectiveMode,
                bits,
                source: "unknown",
                worldWritable: false,
                groupWritable: false,
                worldReadable: false,
                groupReadable: false,
                error: acl.error,
            };
        }
        return {
            ok: true,
            isSymlink: st.isSymlink,
            isDir: effectiveIsDir,
            mode: effectiveMode,
            bits,
            source: "windows-acl",
            worldWritable: acl.untrustedWorld.some((entry) => entry.canWrite),
            groupWritable: acl.untrustedGroup.some((entry) => entry.canWrite),
            worldReadable: acl.untrustedWorld.some((entry) => entry.canRead),
            groupReadable: acl.untrustedGroup.some((entry) => entry.canRead),
            aclSummary: (0, windows_acl_js_1.formatWindowsAclSummary)(acl),
        };
    }
    return {
        ok: true,
        isSymlink: st.isSymlink,
        isDir: effectiveIsDir,
        mode: effectiveMode,
        bits,
        source: "posix",
        worldWritable: isWorldWritable(bits),
        groupWritable: isGroupWritable(bits),
        worldReadable: isWorldReadable(bits),
        groupReadable: isGroupReadable(bits),
    };
}
function formatPermissionDetail(targetPath, perms) {
    if (perms.source === "windows-acl") {
        const summary = perms.aclSummary ?? "unknown";
        return `${targetPath} acl=${summary}`;
    }
    return `${targetPath} mode=${formatOctal(perms.bits)}`;
}
function formatPermissionRemediation(params) {
    if (params.perms.source === "windows-acl") {
        return (0, windows_acl_js_1.formatIcaclsResetCommand)(params.targetPath, { isDir: params.isDir, env: params.env });
    }
    const mode = params.posixMode.toString(8).padStart(3, "0");
    return `chmod ${mode} ${params.targetPath}`;
}
function modeBits(mode) {
    if (mode == null) {
        return null;
    }
    return mode & 0o777;
}
function formatOctal(bits) {
    if (bits == null) {
        return "unknown";
    }
    return bits.toString(8).padStart(3, "0");
}
function isWorldWritable(bits) {
    if (bits == null) {
        return false;
    }
    return (bits & 0o002) !== 0;
}
function isGroupWritable(bits) {
    if (bits == null) {
        return false;
    }
    return (bits & 0o020) !== 0;
}
function isWorldReadable(bits) {
    if (bits == null) {
        return false;
    }
    return (bits & 0o004) !== 0;
}
function isGroupReadable(bits) {
    if (bits == null) {
        return false;
    }
    return (bits & 0o040) !== 0;
}
