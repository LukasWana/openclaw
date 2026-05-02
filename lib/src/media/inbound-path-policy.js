"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isValidInboundPathRootPattern = isValidInboundPathRootPattern;
exports.normalizeInboundPathRoots = normalizeInboundPathRoots;
exports.mergeInboundPathRoots = mergeInboundPathRoots;
exports.isInboundPathAllowed = isInboundPathAllowed;
const node_path_1 = __importDefault(require("node:path"));
const WILDCARD_SEGMENT = "*";
const WINDOWS_DRIVE_ABS_RE = /^[A-Za-z]:\//;
const WINDOWS_DRIVE_ROOT_RE = /^[A-Za-z]:$/;
function normalizePosixAbsolutePath(value) {
    const trimmed = value.trim();
    if (!trimmed || trimmed.includes("\0")) {
        return undefined;
    }
    const normalized = node_path_1.default.posix.normalize(trimmed.replaceAll("\\", "/"));
    const isAbsolute = normalized.startsWith("/") || WINDOWS_DRIVE_ABS_RE.test(normalized);
    if (!isAbsolute || normalized === "/") {
        return undefined;
    }
    const withoutTrailingSlash = normalized.endsWith("/") ? normalized.slice(0, -1) : normalized;
    if (WINDOWS_DRIVE_ROOT_RE.test(withoutTrailingSlash)) {
        return undefined;
    }
    return withoutTrailingSlash;
}
function splitPathSegments(value) {
    return value.split("/").filter(Boolean);
}
function matchesRootPattern(params) {
    const candidateSegments = splitPathSegments(params.candidatePath);
    const rootSegments = splitPathSegments(params.rootPattern);
    if (candidateSegments.length < rootSegments.length) {
        return false;
    }
    for (let idx = 0; idx < rootSegments.length; idx += 1) {
        const expected = rootSegments[idx];
        const actual = candidateSegments[idx];
        if (expected === WILDCARD_SEGMENT) {
            continue;
        }
        if (expected !== actual) {
            return false;
        }
    }
    return true;
}
function isValidInboundPathRootPattern(value) {
    const normalized = normalizePosixAbsolutePath(value);
    if (!normalized) {
        return false;
    }
    const segments = splitPathSegments(normalized);
    if (segments.length === 0) {
        return false;
    }
    return segments.every((segment) => segment === WILDCARD_SEGMENT || !segment.includes("*"));
}
function normalizeInboundPathRoots(roots) {
    const normalized = [];
    const seen = new Set();
    for (const root of roots ?? []) {
        if (typeof root !== "string") {
            continue;
        }
        if (!isValidInboundPathRootPattern(root)) {
            continue;
        }
        const candidate = normalizePosixAbsolutePath(root);
        if (!candidate || seen.has(candidate)) {
            continue;
        }
        seen.add(candidate);
        normalized.push(candidate);
    }
    return normalized;
}
function mergeInboundPathRoots(...rootsLists) {
    const merged = [];
    const seen = new Set();
    for (const roots of rootsLists) {
        const normalized = normalizeInboundPathRoots(roots);
        for (const root of normalized) {
            if (seen.has(root)) {
                continue;
            }
            seen.add(root);
            merged.push(root);
        }
    }
    return merged;
}
function isInboundPathAllowed(params) {
    const candidatePath = normalizePosixAbsolutePath(params.filePath);
    if (!candidatePath) {
        return false;
    }
    const roots = normalizeInboundPathRoots(params.roots);
    const effectiveRoots = roots.length > 0 ? roots : normalizeInboundPathRoots(params.fallbackRoots ?? undefined);
    if (effectiveRoots.length === 0) {
        return false;
    }
    return effectiveRoots.some((rootPattern) => matchesRootPattern({ candidatePath, rootPattern }));
}
