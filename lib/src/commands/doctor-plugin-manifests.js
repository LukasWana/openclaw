"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectLegacyPluginManifestContractMigrations = collectLegacyPluginManifestContractMigrations;
exports.maybeRepairLegacyPluginManifestContracts = maybeRepairLegacyPluginManifestContracts;
const node_fs_1 = __importDefault(require("node:fs"));
const zod_1 = require("zod");
const manifest_registry_js_1 = require("../plugins/manifest-registry.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const string_normalization_js_1 = require("../shared/string-normalization.js");
const note_js_1 = require("../terminal/note.js");
const utils_js_1 = require("../utils.js");
const zod_parse_js_1 = require("../utils/zod-parse.js");
const LEGACY_MANIFEST_CONTRACT_KEYS = [
    "speechProviders",
    "mediaUnderstandingProviders",
    "imageGenerationProviders",
];
const JsonRecordSchema = zod_1.z.record(zod_1.z.string(), zod_1.z.unknown());
function readManifestJson(manifestPath) {
    try {
        return (0, zod_parse_js_1.safeParseJsonWithSchema)(JsonRecordSchema, node_fs_1.default.readFileSync(manifestPath, "utf-8"));
    }
    catch {
        return null;
    }
}
function buildLegacyManifestContractMigration(params) {
    const nextRaw = { ...params.raw };
    const parsedContracts = (0, zod_parse_js_1.safeParseWithSchema)(JsonRecordSchema, params.raw.contracts);
    const nextContracts = parsedContracts ? { ...parsedContracts } : {};
    const changeLines = [];
    for (const key of LEGACY_MANIFEST_CONTRACT_KEYS) {
        if (!(key in params.raw)) {
            continue;
        }
        const legacyValues = (0, string_normalization_js_1.normalizeTrimmedStringList)(params.raw[key]);
        const contractValues = (0, string_normalization_js_1.normalizeTrimmedStringList)(nextContracts[key]);
        if (legacyValues.length > 0 && contractValues.length === 0) {
            nextContracts[key] = legacyValues;
            changeLines.push(`- ${(0, utils_js_1.shortenHomePath)(params.manifestPath)}: moved ${key} to contracts.${key}`);
        }
        else {
            changeLines.push(`- ${(0, utils_js_1.shortenHomePath)(params.manifestPath)}: removed legacy ${key} (kept contracts.${key})`);
        }
        delete nextRaw[key];
    }
    if (changeLines.length === 0) {
        return null;
    }
    if (Object.keys(nextContracts).length > 0) {
        nextRaw.contracts = nextContracts;
    }
    else {
        delete nextRaw.contracts;
    }
    const pluginId = (0, string_coerce_js_1.normalizeOptionalString)(params.raw.id) ?? params.manifestPath;
    return {
        manifestPath: params.manifestPath,
        pluginId,
        nextRaw,
        changeLines,
    };
}
function collectLegacyPluginManifestContractMigrations(params) {
    const seen = new Set();
    const migrations = [];
    for (const plugin of (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        cache: false,
        ...(params?.env ? { env: params.env } : {}),
    }).plugins) {
        if (seen.has(plugin.manifestPath)) {
            continue;
        }
        seen.add(plugin.manifestPath);
        const raw = readManifestJson(plugin.manifestPath);
        if (!raw) {
            continue;
        }
        const migration = buildLegacyManifestContractMigration({
            manifestPath: plugin.manifestPath,
            raw,
        });
        if (migration) {
            migrations.push(migration);
        }
    }
    return migrations.toSorted((left, right) => left.manifestPath.localeCompare(right.manifestPath));
}
async function maybeRepairLegacyPluginManifestContracts(params) {
    const migrations = collectLegacyPluginManifestContractMigrations(params.env ? { env: params.env } : undefined);
    if (migrations.length === 0) {
        return;
    }
    (0, note_js_1.note)([
        "Legacy plugin manifest capability keys detected.",
        ...migrations.flatMap((migration) => migration.changeLines),
    ].join("\n"), "Plugin manifests");
    const shouldRepair = params.prompter.shouldRepair ||
        (await params.prompter.confirmAutoFix({
            message: "Rewrite legacy plugin manifest capability keys into contracts now?",
            initialValue: true,
        }));
    if (!shouldRepair) {
        return;
    }
    const applied = [];
    for (const migration of migrations) {
        try {
            node_fs_1.default.writeFileSync(migration.manifestPath, `${JSON.stringify(migration.nextRaw, null, 2)}\n`, "utf-8");
            applied.push(...migration.changeLines);
        }
        catch (error) {
            params.runtime.error(`Failed to rewrite legacy plugin manifest at ${migration.manifestPath}: ${String(error)}`);
        }
    }
    if (applied.length > 0) {
        (0, note_js_1.note)(applied.join("\n"), "Doctor changes");
    }
}
