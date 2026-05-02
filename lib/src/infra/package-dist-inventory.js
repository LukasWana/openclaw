"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PACKAGE_DIST_INVENTORY_RELATIVE_PATH = void 0;
exports.collectPackageDistInventory = collectPackageDistInventory;
exports.writePackageDistInventory = writePackageDistInventory;
exports.readPackageDistInventory = readPackageDistInventory;
exports.readPackageDistInventoryIfPresent = readPackageDistInventoryIfPresent;
exports.collectPackageDistInventoryErrors = collectPackageDistInventoryErrors;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
exports.PACKAGE_DIST_INVENTORY_RELATIVE_PATH = "dist/postinstall-inventory.json";
const PACKAGED_QA_RUNTIME_PATHS = new Set([
    "dist/extensions/qa-channel/runtime-api.js",
    "dist/extensions/qa-lab/runtime-api.js",
]);
const OMITTED_QA_EXTENSION_PREFIXES = [
    "dist/extensions/qa-channel/",
    "dist/extensions/qa-lab/",
    "dist/extensions/qa-matrix/",
];
const OMITTED_PRIVATE_QA_PLUGIN_SDK_PREFIXES = ["dist/plugin-sdk/extensions/qa-lab/"];
const OMITTED_PRIVATE_QA_PLUGIN_SDK_FILES = new Set([
    "dist/plugin-sdk/qa-lab.d.ts",
    "dist/plugin-sdk/qa-lab.js",
    "dist/plugin-sdk/qa-runtime.d.ts",
    "dist/plugin-sdk/qa-runtime.js",
    "dist/plugin-sdk/src/plugin-sdk/qa-lab.d.ts",
    "dist/plugin-sdk/src/plugin-sdk/qa-runtime.d.ts",
]);
const OMITTED_PRIVATE_QA_DIST_PREFIXES = ["dist/qa-runtime-"];
const OMITTED_DIST_SUBTREE_PATTERNS = [
    /^dist\/extensions\/[^/]+\/node_modules(?:\/|$)/u,
    /^dist\/extensions\/qa-matrix(?:\/|$)/u,
    /^dist\/plugin-sdk\/extensions\/qa-lab(?:\/|$)/u,
];
function normalizeRelativePath(value) {
    return value.replace(/\\/g, "/");
}
function isPackagedDistPath(relativePath) {
    if (!relativePath.startsWith("dist/")) {
        return false;
    }
    if (relativePath === exports.PACKAGE_DIST_INVENTORY_RELATIVE_PATH) {
        return false;
    }
    if (relativePath.endsWith(".map")) {
        return false;
    }
    if (relativePath === "dist/plugin-sdk/.tsbuildinfo") {
        return false;
    }
    if (OMITTED_PRIVATE_QA_PLUGIN_SDK_PREFIXES.some((prefix) => relativePath.startsWith(prefix)) ||
        OMITTED_PRIVATE_QA_PLUGIN_SDK_FILES.has(relativePath) ||
        OMITTED_PRIVATE_QA_DIST_PREFIXES.some((prefix) => relativePath.startsWith(prefix))) {
        return false;
    }
    if (OMITTED_QA_EXTENSION_PREFIXES.some((prefix) => relativePath.startsWith(prefix))) {
        return PACKAGED_QA_RUNTIME_PATHS.has(relativePath);
    }
    return true;
}
function isOmittedDistSubtree(relativePath) {
    return OMITTED_DIST_SUBTREE_PATTERNS.some((pattern) => pattern.test(relativePath));
}
async function collectRelativeFiles(rootDir, baseDir) {
    const rootRelativePath = normalizeRelativePath(node_path_1.default.relative(baseDir, rootDir));
    if (rootRelativePath && isOmittedDistSubtree(rootRelativePath)) {
        return [];
    }
    try {
        const rootStats = await promises_1.default.lstat(rootDir);
        if (!rootStats.isDirectory() || rootStats.isSymbolicLink()) {
            throw new Error(`Unsafe package dist path: ${normalizeRelativePath(node_path_1.default.relative(baseDir, rootDir))}`);
        }
        const entries = await promises_1.default.readdir(rootDir, { withFileTypes: true });
        const files = await Promise.all(entries.map(async (entry) => {
            const entryPath = node_path_1.default.join(rootDir, entry.name);
            const relativePath = normalizeRelativePath(node_path_1.default.relative(baseDir, entryPath));
            if (entry.isSymbolicLink()) {
                throw new Error(`Unsafe package dist path: ${relativePath}`);
            }
            if (entry.isDirectory()) {
                return await collectRelativeFiles(entryPath, baseDir);
            }
            if (entry.isFile()) {
                return isPackagedDistPath(relativePath) ? [relativePath] : [];
            }
            return [];
        }));
        return files.flat().toSorted((left, right) => left.localeCompare(right));
    }
    catch (error) {
        if (error.code === "ENOENT") {
            return [];
        }
        throw error;
    }
}
async function collectPackageDistInventory(packageRoot) {
    return await collectRelativeFiles(node_path_1.default.join(packageRoot, "dist"), packageRoot);
}
async function writePackageDistInventory(packageRoot) {
    const inventory = await collectPackageDistInventory(packageRoot);
    const inventoryPath = node_path_1.default.join(packageRoot, exports.PACKAGE_DIST_INVENTORY_RELATIVE_PATH);
    await promises_1.default.mkdir(node_path_1.default.dirname(inventoryPath), { recursive: true });
    await promises_1.default.writeFile(inventoryPath, `${JSON.stringify(inventory, null, 2)}\n`, "utf8");
    return inventory;
}
async function readPackageDistInventory(packageRoot) {
    const inventoryPath = node_path_1.default.join(packageRoot, exports.PACKAGE_DIST_INVENTORY_RELATIVE_PATH);
    const raw = await promises_1.default.readFile(inventoryPath, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.some((entry) => typeof entry !== "string")) {
        throw new Error(`Invalid package dist inventory at ${exports.PACKAGE_DIST_INVENTORY_RELATIVE_PATH}`);
    }
    return [...new Set(parsed.map(normalizeRelativePath))].toSorted((left, right) => left.localeCompare(right));
}
async function readPackageDistInventoryIfPresent(packageRoot) {
    try {
        return await readPackageDistInventory(packageRoot);
    }
    catch (error) {
        if (error.code === "ENOENT") {
            return null;
        }
        throw error;
    }
}
async function collectPackageDistInventoryErrors(packageRoot) {
    const expectedFiles = await readPackageDistInventoryIfPresent(packageRoot);
    if (expectedFiles === null) {
        return [`missing package dist inventory ${exports.PACKAGE_DIST_INVENTORY_RELATIVE_PATH}`];
    }
    const actualFiles = await collectPackageDistInventory(packageRoot);
    const expectedSet = new Set(expectedFiles);
    const actualSet = new Set(actualFiles);
    const errors = [];
    for (const relativePath of expectedFiles) {
        if (!actualSet.has(relativePath)) {
            errors.push(`missing packaged dist file ${relativePath}`);
        }
    }
    for (const relativePath of actualFiles) {
        if (!expectedSet.has(relativePath)) {
            errors.push(`unexpected packaged dist file ${relativePath}`);
        }
    }
    return errors;
}
