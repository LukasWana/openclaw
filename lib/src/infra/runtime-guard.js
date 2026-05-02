"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseSemver = parseSemver;
exports.isAtLeast = isAtLeast;
exports.detectRuntime = detectRuntime;
exports.runtimeSatisfies = runtimeSatisfies;
exports.isSupportedNodeVersion = isSupportedNodeVersion;
exports.parseMinimumNodeEngine = parseMinimumNodeEngine;
exports.nodeVersionSatisfiesEngine = nodeVersionSatisfiesEngine;
exports.assertSupportedRuntime = assertSupportedRuntime;
const node_process_1 = __importDefault(require("node:process"));
const runtime_js_1 = require("../runtime.js");
const MIN_NODE = { major: 22, minor: 14, patch: 0 };
const MINIMUM_ENGINE_RE = /^\s*>=\s*v?(\d+\.\d+\.\d+)\s*$/i;
const SEMVER_RE = /(\d+)\.(\d+)\.(\d+)/;
function parseSemver(version) {
    if (!version) {
        return null;
    }
    const match = version.match(SEMVER_RE);
    if (!match) {
        return null;
    }
    const [, major, minor, patch] = match;
    return {
        major: Number.parseInt(major, 10),
        minor: Number.parseInt(minor, 10),
        patch: Number.parseInt(patch, 10),
    };
}
function isAtLeast(version, minimum) {
    if (!version) {
        return false;
    }
    if (version.major !== minimum.major) {
        return version.major > minimum.major;
    }
    if (version.minor !== minimum.minor) {
        return version.minor > minimum.minor;
    }
    return version.patch >= minimum.patch;
}
function detectRuntime() {
    const kind = node_process_1.default.versions?.node ? "node" : "unknown";
    const version = node_process_1.default.versions?.node ?? null;
    return {
        kind,
        version,
        execPath: node_process_1.default.execPath ?? null,
        pathEnv: node_process_1.default.env.PATH ?? "(not set)",
    };
}
function runtimeSatisfies(details) {
    const parsed = parseSemver(details.version);
    if (details.kind === "node") {
        return isAtLeast(parsed, MIN_NODE);
    }
    return false;
}
function isSupportedNodeVersion(version) {
    return isAtLeast(parseSemver(version), MIN_NODE);
}
function parseMinimumNodeEngine(engine) {
    if (!engine) {
        return null;
    }
    const match = engine.match(MINIMUM_ENGINE_RE);
    if (!match) {
        return null;
    }
    return parseSemver(match[1] ?? null);
}
function nodeVersionSatisfiesEngine(version, engine) {
    const minimum = parseMinimumNodeEngine(engine);
    if (!minimum) {
        return null;
    }
    return isAtLeast(parseSemver(version), minimum);
}
function assertSupportedRuntime(runtime = runtime_js_1.defaultRuntime, details = detectRuntime()) {
    if (runtimeSatisfies(details)) {
        return;
    }
    const versionLabel = details.version ?? "unknown";
    const runtimeLabel = details.kind === "unknown" ? "unknown runtime" : `${details.kind} ${versionLabel}`;
    const execLabel = details.execPath ?? "unknown";
    runtime.error([
        "openclaw requires Node >=22.14.0.",
        `Detected: ${runtimeLabel} (exec: ${execLabel}).`,
        `PATH searched: ${details.pathEnv}`,
        "Install Node: https://nodejs.org/en/download",
        "Upgrade Node and re-run openclaw.",
    ].join("\n"));
    runtime.exit(1);
}
