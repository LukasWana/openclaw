"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readRegistry = readRegistry;
exports.updateRegistry = updateRegistry;
exports.removeRegistryEntry = removeRegistryEntry;
exports.readBrowserRegistry = readBrowserRegistry;
exports.updateBrowserRegistry = updateBrowserRegistry;
exports.removeBrowserRegistryEntry = removeBrowserRegistryEntry;
const promises_1 = __importDefault(require("node:fs/promises"));
const zod_1 = require("zod");
const json_files_js_1 = require("../../infra/json-files.js");
const zod_parse_js_1 = require("../../utils/zod-parse.js");
const session_write_lock_js_1 = require("../session-write-lock.js");
const constants_js_1 = require("./constants.js");
const RegistryEntrySchema = zod_1.z
    .object({
    containerName: zod_1.z.string(),
})
    .passthrough();
const RegistryFileSchema = zod_1.z.object({
    entries: zod_1.z.array(RegistryEntrySchema),
});
function normalizeSandboxRegistryEntry(entry) {
    return {
        ...entry,
        backendId: entry.backendId?.trim() || "docker",
        runtimeLabel: entry.runtimeLabel?.trim() || entry.containerName,
        configLabelKind: entry.configLabelKind?.trim() || "Image",
    };
}
async function withRegistryLock(registryPath, fn) {
    const lock = await (0, session_write_lock_js_1.acquireSessionWriteLock)({
        sessionFile: registryPath,
        allowReentrant: false,
        timeoutMs: 60000,
    });
    try {
        return await fn();
    }
    finally {
        await lock.release();
    }
}
async function readRegistryFromFile(registryPath, mode) {
    try {
        const raw = await promises_1.default.readFile(registryPath, "utf-8");
        const parsed = (0, zod_parse_js_1.safeParseJsonWithSchema)(RegistryFileSchema, raw);
        if (parsed) {
            return parsed;
        }
        if (mode === "fallback") {
            return { entries: [] };
        }
        throw new Error(`Invalid sandbox registry format: ${registryPath}`);
    }
    catch (error) {
        const code = error?.code;
        if (code === "ENOENT") {
            return { entries: [] };
        }
        if (mode === "fallback") {
            return { entries: [] };
        }
        if (error instanceof Error) {
            throw error;
        }
        throw new Error(`Failed to read sandbox registry file: ${registryPath}`, { cause: error });
    }
}
async function writeRegistryFile(registryPath, registry) {
    await (0, json_files_js_1.writeJsonAtomic)(registryPath, registry, { trailingNewline: true });
}
async function readRegistry() {
    const registry = await readRegistryFromFile(constants_js_1.SANDBOX_REGISTRY_PATH, "fallback");
    return {
        entries: registry.entries.map((entry) => normalizeSandboxRegistryEntry(entry)),
    };
}
function upsertEntry(entries, entry) {
    const existing = entries.find((item) => item.containerName === entry.containerName);
    const next = entries.filter((item) => item.containerName !== entry.containerName);
    next.push({
        ...entry,
        backendId: entry.backendId ?? existing?.backendId,
        runtimeLabel: entry.runtimeLabel ?? existing?.runtimeLabel,
        createdAtMs: existing?.createdAtMs ?? entry.createdAtMs,
        image: existing?.image ?? entry.image,
        configLabelKind: entry.configLabelKind ?? existing?.configLabelKind,
        configHash: entry.configHash ?? existing?.configHash,
    });
    return next;
}
function removeEntry(entries, containerName) {
    return entries.filter((entry) => entry.containerName !== containerName);
}
async function withRegistryMutation(registryPath, mutate) {
    await withRegistryLock(registryPath, async () => {
        const registry = await readRegistryFromFile(registryPath, "strict");
        const next = mutate(registry.entries);
        if (next === null) {
            return;
        }
        await writeRegistryFile(registryPath, { entries: next });
    });
}
async function updateRegistry(entry) {
    await withRegistryMutation(constants_js_1.SANDBOX_REGISTRY_PATH, (entries) => upsertEntry(entries, entry));
}
async function removeRegistryEntry(containerName) {
    await withRegistryMutation(constants_js_1.SANDBOX_REGISTRY_PATH, (entries) => {
        const next = removeEntry(entries, containerName);
        if (next.length === entries.length) {
            return null;
        }
        return next;
    });
}
async function readBrowserRegistry() {
    return await readRegistryFromFile(constants_js_1.SANDBOX_BROWSER_REGISTRY_PATH, "fallback");
}
async function updateBrowserRegistry(entry) {
    await withRegistryMutation(constants_js_1.SANDBOX_BROWSER_REGISTRY_PATH, (entries) => upsertEntry(entries, entry));
}
async function removeBrowserRegistryEntry(containerName) {
    await withRegistryMutation(constants_js_1.SANDBOX_BROWSER_REGISTRY_PATH, (entries) => {
        const next = removeEntry(entries, containerName);
        if (next.length === entries.length) {
            return null;
        }
        return next;
    });
}
