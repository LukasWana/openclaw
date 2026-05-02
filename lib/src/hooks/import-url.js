"use strict";
/**
 * Build an import URL for a hook handler module.
 *
 * Bundled hooks (shipped in dist/) are immutable between installs, so they
 * can be imported without a cache-busting suffix — letting V8 reuse its
 * module cache across gateway restarts.
 *
 * Workspace, managed, and plugin hooks may be edited by the user between
 * restarts. For those we append `?t=<mtime>&s=<size>` so the module key
 * reflects on-disk changes while staying stable for unchanged files.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildImportUrl = buildImportUrl;
const node_fs_1 = __importDefault(require("node:fs"));
const node_url_1 = require("node:url");
/**
 * Sources whose handler files never change between `npm install` runs.
 * Imports from these sources skip cache busting entirely.
 */
const IMMUTABLE_SOURCES = new Set(["openclaw-bundled"]);
function buildImportUrl(handlerPath, source) {
    const base = (0, node_url_1.pathToFileURL)(handlerPath).href;
    if (IMMUTABLE_SOURCES.has(source)) {
        return base;
    }
    // Use file metadata so the cache key only changes when the file changes
    try {
        const { mtimeMs, size } = node_fs_1.default.statSync(handlerPath);
        return `${base}?t=${mtimeMs}&s=${size}`;
    }
    catch {
        // If stat fails (unlikely), fall back to Date.now() to guarantee freshness
        return `${base}?t=${Date.now()}`;
    }
}
