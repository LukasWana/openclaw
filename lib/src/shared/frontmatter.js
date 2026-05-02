"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeStringList = normalizeStringList;
exports.getFrontmatterString = getFrontmatterString;
exports.parseFrontmatterBool = parseFrontmatterBool;
exports.resolveOpenClawManifestBlock = resolveOpenClawManifestBlock;
exports.resolveOpenClawManifestRequires = resolveOpenClawManifestRequires;
exports.resolveOpenClawManifestInstall = resolveOpenClawManifestInstall;
exports.resolveOpenClawManifestOs = resolveOpenClawManifestOs;
exports.parseOpenClawManifestInstallBase = parseOpenClawManifestInstallBase;
exports.applyOpenClawManifestInstallCommonFields = applyOpenClawManifestInstallCommonFields;
const json5_1 = __importDefault(require("json5"));
const legacy_names_js_1 = require("../compat/legacy-names.js");
const boolean_js_1 = require("../utils/boolean.js");
const string_coerce_js_1 = require("./string-coerce.js");
const string_normalization_js_1 = require("./string-normalization.js");
function normalizeStringList(input) {
    return (0, string_normalization_js_1.normalizeCsvOrLooseStringList)(input);
}
function getFrontmatterString(frontmatter, key) {
    return (0, string_coerce_js_1.readStringValue)(frontmatter[key]);
}
function parseFrontmatterBool(value, fallback) {
    const parsed = (0, boolean_js_1.parseBooleanValue)(value);
    return parsed === undefined ? fallback : parsed;
}
function resolveOpenClawManifestBlock(params) {
    const raw = getFrontmatterString(params.frontmatter, params.key ?? "metadata");
    if (!raw) {
        return undefined;
    }
    try {
        const parsed = json5_1.default.parse(raw);
        if (!parsed || typeof parsed !== "object") {
            return undefined;
        }
        const manifestKeys = [legacy_names_js_1.MANIFEST_KEY, ...legacy_names_js_1.LEGACY_MANIFEST_KEYS];
        for (const key of manifestKeys) {
            const candidate = parsed[key];
            if (candidate && typeof candidate === "object") {
                return candidate;
            }
        }
        return undefined;
    }
    catch {
        return undefined;
    }
}
function resolveOpenClawManifestRequires(metadataObj) {
    const requiresRaw = typeof metadataObj.requires === "object" && metadataObj.requires !== null
        ? metadataObj.requires
        : undefined;
    if (!requiresRaw) {
        return undefined;
    }
    return {
        bins: normalizeStringList(requiresRaw.bins),
        anyBins: normalizeStringList(requiresRaw.anyBins),
        env: normalizeStringList(requiresRaw.env),
        config: normalizeStringList(requiresRaw.config),
    };
}
function resolveOpenClawManifestInstall(metadataObj, parseInstallSpec) {
    const installRaw = Array.isArray(metadataObj.install) ? metadataObj.install : [];
    return installRaw
        .map((entry) => parseInstallSpec(entry))
        .filter((entry) => Boolean(entry));
}
function resolveOpenClawManifestOs(metadataObj) {
    return normalizeStringList(metadataObj.os);
}
function parseOpenClawManifestInstallBase(input, allowedKinds) {
    if (!input || typeof input !== "object") {
        return undefined;
    }
    const raw = input;
    const kindRaw = typeof raw.kind === "string" ? raw.kind : typeof raw.type === "string" ? raw.type : "";
    const kind = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(kindRaw) ?? "";
    if (!allowedKinds.includes(kind)) {
        return undefined;
    }
    const spec = {
        raw,
        kind,
    };
    if (typeof raw.id === "string") {
        spec.id = raw.id;
    }
    if (typeof raw.label === "string") {
        spec.label = raw.label;
    }
    const bins = normalizeStringList(raw.bins);
    if (bins.length > 0) {
        spec.bins = bins;
    }
    return spec;
}
function applyOpenClawManifestInstallCommonFields(spec, parsed) {
    if (parsed.id) {
        spec.id = parsed.id;
    }
    if (parsed.label) {
        spec.label = parsed.label;
    }
    if (parsed.bins) {
        spec.bins = parsed.bins;
    }
    return spec;
}
