"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.loadPrecomputedRootHelpText = loadPrecomputedRootHelpText;
exports.outputPrecomputedRootHelpText = outputPrecomputedRootHelpText;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
let precomputedRootHelpText;
function loadPrecomputedRootHelpText() {
    if (precomputedRootHelpText !== undefined) {
        return precomputedRootHelpText;
    }
    try {
        const metadataPath = node_path_1.default.resolve(node_path_1.default.dirname((0, node_url_1.fileURLToPath)(import.meta.url)), "..", "cli-startup-metadata.json");
        const raw = node_fs_1.default.readFileSync(metadataPath, "utf8");
        const parsed = JSON.parse(raw);
        if (typeof parsed.rootHelpText === "string" && parsed.rootHelpText.length > 0) {
            precomputedRootHelpText = parsed.rootHelpText;
            return precomputedRootHelpText;
        }
    }
    catch {
        // Fall back to live root-help rendering.
    }
    precomputedRootHelpText = null;
    return null;
}
function outputPrecomputedRootHelpText() {
    const rootHelpText = loadPrecomputedRootHelpText();
    if (!rootHelpText) {
        return false;
    }
    process.stdout.write(rootHelpText);
    return true;
}
exports.__testing = {
    resetPrecomputedRootHelpTextForTests() {
        precomputedRootHelpText = undefined;
    },
};
