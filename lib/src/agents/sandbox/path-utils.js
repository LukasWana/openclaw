"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeContainerPath = normalizeContainerPath;
exports.isPathInsideContainerRoot = isPathInsideContainerRoot;
const node_path_1 = __importDefault(require("node:path"));
function normalizeContainerPath(value) {
    const normalized = node_path_1.default.posix.normalize(value);
    return normalized === "." ? "/" : normalized;
}
function isPathInsideContainerRoot(root, target) {
    const normalizedRoot = normalizeContainerPath(root);
    const normalizedTarget = normalizeContainerPath(target);
    if (normalizedRoot === "/") {
        return true;
    }
    return normalizedTarget === normalizedRoot || normalizedTarget.startsWith(`${normalizedRoot}/`);
}
