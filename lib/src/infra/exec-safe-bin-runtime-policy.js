"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isInterpreterLikeSafeBin = isInterpreterLikeSafeBin;
exports.listInterpreterLikeSafeBins = listInterpreterLikeSafeBins;
exports.resolveMergedSafeBinProfileFixtures = resolveMergedSafeBinProfileFixtures;
exports.resolveExecSafeBinRuntimePolicy = resolveExecSafeBinRuntimePolicy;
const exec_approvals_allowlist_js_1 = require("./exec-approvals-allowlist.js");
const exec_safe_bin_policy_js_1 = require("./exec-safe-bin-policy.js");
const exec_safe_bin_semantics_js_1 = require("./exec-safe-bin-semantics.js");
const exec_safe_bin_trust_js_1 = require("./exec-safe-bin-trust.js");
const INTERPRETER_LIKE_SAFE_BINS = new Set([
    "ash",
    "awk",
    "bash",
    "busybox",
    "bun",
    "cmd",
    "cmd.exe",
    "cscript",
    "dash",
    "deno",
    "fish",
    "gawk",
    "gsed",
    "ksh",
    "lua",
    "mawk",
    "nawk",
    "node",
    "nodejs",
    "perl",
    "php",
    "powershell",
    "powershell.exe",
    "pypy",
    "pwsh",
    "pwsh.exe",
    "python",
    "python2",
    "python3",
    "ruby",
    "sed",
    "sh",
    "toybox",
    "wscript",
    "zsh",
]);
const INTERPRETER_LIKE_PATTERNS = [
    /^python\d+(?:\.\d+)?$/,
    /^ruby\d+(?:\.\d+)?$/,
    /^perl\d+(?:\.\d+)?$/,
    /^php\d+(?:\.\d+)?$/,
    /^node\d+(?:\.\d+)?$/,
];
function isInterpreterLikeSafeBin(raw) {
    const normalized = (0, exec_safe_bin_semantics_js_1.normalizeSafeBinName)(raw);
    if (!normalized) {
        return false;
    }
    if (INTERPRETER_LIKE_SAFE_BINS.has(normalized)) {
        return true;
    }
    return INTERPRETER_LIKE_PATTERNS.some((pattern) => pattern.test(normalized));
}
function listInterpreterLikeSafeBins(entries) {
    return Array.from(entries)
        .map((entry) => (0, exec_safe_bin_semantics_js_1.normalizeSafeBinName)(entry))
        .filter((entry) => entry.length > 0 && isInterpreterLikeSafeBin(entry))
        .toSorted();
}
function resolveMergedSafeBinProfileFixtures(params) {
    const global = (0, exec_safe_bin_policy_js_1.normalizeSafeBinProfileFixtures)(params.global?.safeBinProfiles);
    const local = (0, exec_safe_bin_policy_js_1.normalizeSafeBinProfileFixtures)(params.local?.safeBinProfiles);
    if (Object.keys(global).length === 0 && Object.keys(local).length === 0) {
        return undefined;
    }
    return {
        ...global,
        ...local,
    };
}
function resolveExecSafeBinRuntimePolicy(params) {
    const safeBins = (0, exec_approvals_allowlist_js_1.resolveSafeBins)(params.local?.safeBins ?? params.global?.safeBins);
    const safeBinProfiles = (0, exec_safe_bin_policy_js_1.resolveSafeBinProfiles)(resolveMergedSafeBinProfileFixtures({
        global: params.global,
        local: params.local,
    }));
    const unprofiledSafeBins = Array.from(safeBins)
        .filter((entry) => !safeBinProfiles[entry])
        .toSorted();
    const explicitTrustedSafeBinDirs = [
        ...(0, exec_safe_bin_trust_js_1.normalizeTrustedSafeBinDirs)(params.global?.safeBinTrustedDirs),
        ...(0, exec_safe_bin_trust_js_1.normalizeTrustedSafeBinDirs)(params.local?.safeBinTrustedDirs),
    ];
    const trustedSafeBinDirs = (0, exec_safe_bin_trust_js_1.getTrustedSafeBinDirs)({
        extraDirs: explicitTrustedSafeBinDirs,
    });
    const writableTrustedSafeBinDirs = (0, exec_safe_bin_trust_js_1.listWritableExplicitTrustedSafeBinDirs)(explicitTrustedSafeBinDirs);
    if (params.onWarning) {
        for (const hit of writableTrustedSafeBinDirs) {
            const scope = hit.worldWritable || hit.groupWritable
                ? hit.worldWritable
                    ? "world-writable"
                    : "group-writable"
                : "writable";
            params.onWarning(`exec: safeBinTrustedDirs includes ${scope} directory '${hit.dir}'; remove trust or tighten permissions (for example chmod 755).`);
        }
    }
    return {
        safeBins,
        safeBinProfiles,
        trustedSafeBinDirs,
        unprofiledSafeBins,
        unprofiledInterpreterSafeBins: listInterpreterLikeSafeBins(unprofiledSafeBins),
        writableTrustedSafeBinDirs,
    };
}
