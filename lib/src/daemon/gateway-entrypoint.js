"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isGatewayDistEntrypointPath = isGatewayDistEntrypointPath;
exports.buildGatewayInstallEntrypointCandidates = buildGatewayInstallEntrypointCandidates;
exports.buildGatewayDistEntrypointCandidates = buildGatewayDistEntrypointCandidates;
exports.findFirstAccessibleGatewayEntrypoint = findFirstAccessibleGatewayEntrypoint;
exports.resolveGatewayInstallEntrypoint = resolveGatewayInstallEntrypoint;
const node_path_1 = __importDefault(require("node:path"));
const utils_js_1 = require("../utils.js");
const GATEWAY_DIST_ENTRYPOINT_BASENAMES = [
    "index.js",
    "index.mjs",
    "entry.js",
    "entry.mjs",
];
function isGatewayDistEntrypointPath(inputPath) {
    return /[/\\]dist[/\\].+\.(cjs|js|mjs)$/.test(inputPath);
}
function buildGatewayInstallEntrypointCandidates(root) {
    if (!root) {
        return [];
    }
    return GATEWAY_DIST_ENTRYPOINT_BASENAMES.map((basename) => node_path_1.default.join(root, "dist", basename));
}
function buildGatewayDistEntrypointCandidates(...inputs) {
    const distDirs = [];
    const seenDirs = new Set();
    for (const inputPath of inputs) {
        if (!isGatewayDistEntrypointPath(inputPath)) {
            continue;
        }
        const distDir = node_path_1.default.dirname(inputPath);
        if (seenDirs.has(distDir)) {
            continue;
        }
        seenDirs.add(distDir);
        distDirs.push(distDir);
    }
    const candidates = [];
    for (const basename of GATEWAY_DIST_ENTRYPOINT_BASENAMES) {
        for (const distDir of distDirs) {
            candidates.push(node_path_1.default.join(distDir, basename));
        }
    }
    return candidates;
}
async function findFirstAccessibleGatewayEntrypoint(candidates, exists = utils_js_1.pathExists) {
    for (const candidate of candidates) {
        if (await exists(candidate)) {
            return candidate;
        }
    }
    return undefined;
}
async function resolveGatewayInstallEntrypoint(root, exists = utils_js_1.pathExists) {
    return findFirstAccessibleGatewayEntrypoint(buildGatewayInstallEntrypointCandidates(root), exists);
}
