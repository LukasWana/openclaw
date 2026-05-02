"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseFrontmatter = parseFrontmatter;
exports.resolveOpenClawMetadata = resolveOpenClawMetadata;
exports.resolveSkillInvocationPolicy = resolveSkillInvocationPolicy;
exports.resolveSkillKey = resolveSkillKey;
const npm_registry_spec_js_1 = require("../../infra/npm-registry-spec.js");
const frontmatter_js_1 = require("../../markdown/frontmatter.js");
const frontmatter_js_2 = require("../../shared/frontmatter.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function parseFrontmatter(content) {
    return (0, frontmatter_js_1.parseFrontmatterBlock)(content);
}
const BREW_FORMULA_PATTERN = /^[A-Za-z0-9][A-Za-z0-9@+._/-]*$/;
const GO_MODULE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._~+\-/]*(?:@[A-Za-z0-9][A-Za-z0-9._~+\-/]*)?$/;
const UV_PACKAGE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._\-[\]=<>!~+,]*$/;
function normalizeSafeBrewFormula(raw) {
    if (typeof raw !== "string") {
        return undefined;
    }
    const formula = raw.trim();
    if (!formula || formula.startsWith("-") || formula.includes("\\") || formula.includes("..")) {
        return undefined;
    }
    if (!BREW_FORMULA_PATTERN.test(formula)) {
        return undefined;
    }
    return formula;
}
function normalizeSafeNpmSpec(raw) {
    if (typeof raw !== "string") {
        return undefined;
    }
    const spec = raw.trim();
    if (!spec || spec.startsWith("-")) {
        return undefined;
    }
    if ((0, npm_registry_spec_js_1.validateRegistryNpmSpec)(spec) !== null) {
        return undefined;
    }
    return spec;
}
function normalizeSafeGoModule(raw) {
    if (typeof raw !== "string") {
        return undefined;
    }
    const moduleSpec = raw.trim();
    if (!moduleSpec ||
        moduleSpec.startsWith("-") ||
        moduleSpec.includes("\\") ||
        moduleSpec.includes("://")) {
        return undefined;
    }
    if (!GO_MODULE_PATTERN.test(moduleSpec)) {
        return undefined;
    }
    return moduleSpec;
}
function normalizeSafeUvPackage(raw) {
    if (typeof raw !== "string") {
        return undefined;
    }
    const pkg = raw.trim();
    if (!pkg || pkg.startsWith("-") || pkg.includes("\\") || pkg.includes("://")) {
        return undefined;
    }
    if (!UV_PACKAGE_PATTERN.test(pkg)) {
        return undefined;
    }
    return pkg;
}
function normalizeSafeDownloadUrl(raw) {
    if (typeof raw !== "string") {
        return undefined;
    }
    const value = raw.trim();
    if (!value || /\s/.test(value)) {
        return undefined;
    }
    try {
        const parsed = new URL(value);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            return undefined;
        }
        return parsed.toString();
    }
    catch {
        return undefined;
    }
}
function parseInstallSpec(input) {
    const parsed = (0, frontmatter_js_2.parseOpenClawManifestInstallBase)(input, ["brew", "node", "go", "uv", "download"]);
    if (!parsed) {
        return undefined;
    }
    const { raw } = parsed;
    const spec = (0, frontmatter_js_2.applyOpenClawManifestInstallCommonFields)({
        kind: parsed.kind,
    }, parsed);
    const osList = (0, frontmatter_js_2.normalizeStringList)(raw.os);
    if (osList.length > 0) {
        spec.os = osList;
    }
    const formula = normalizeSafeBrewFormula(raw.formula);
    if (formula) {
        spec.formula = formula;
    }
    const cask = normalizeSafeBrewFormula(raw.cask);
    if (!spec.formula && cask) {
        spec.formula = cask;
    }
    if (spec.kind === "node") {
        const pkg = normalizeSafeNpmSpec(raw.package);
        if (pkg) {
            spec.package = pkg;
        }
    }
    else if (spec.kind === "uv") {
        const pkg = normalizeSafeUvPackage(raw.package);
        if (pkg) {
            spec.package = pkg;
        }
    }
    const moduleSpec = normalizeSafeGoModule(raw.module);
    if (moduleSpec) {
        spec.module = moduleSpec;
    }
    const downloadUrl = normalizeSafeDownloadUrl(raw.url);
    if (downloadUrl) {
        spec.url = downloadUrl;
    }
    if (typeof raw.archive === "string") {
        spec.archive = raw.archive;
    }
    if (typeof raw.extract === "boolean") {
        spec.extract = raw.extract;
    }
    if (typeof raw.stripComponents === "number") {
        spec.stripComponents = raw.stripComponents;
    }
    if (typeof raw.targetDir === "string") {
        spec.targetDir = raw.targetDir;
    }
    if (spec.kind === "brew" && !spec.formula) {
        return undefined;
    }
    if (spec.kind === "node" && !spec.package) {
        return undefined;
    }
    if (spec.kind === "go" && !spec.module) {
        return undefined;
    }
    if (spec.kind === "uv" && !spec.package) {
        return undefined;
    }
    if (spec.kind === "download" && !spec.url) {
        return undefined;
    }
    return spec;
}
function resolveOpenClawMetadata(frontmatter) {
    const metadataObj = (0, frontmatter_js_2.resolveOpenClawManifestBlock)({ frontmatter });
    if (!metadataObj) {
        return undefined;
    }
    const requires = (0, frontmatter_js_2.resolveOpenClawManifestRequires)(metadataObj);
    const install = (0, frontmatter_js_2.resolveOpenClawManifestInstall)(metadataObj, parseInstallSpec);
    const osRaw = (0, frontmatter_js_2.resolveOpenClawManifestOs)(metadataObj);
    return {
        always: typeof metadataObj.always === "boolean" ? metadataObj.always : undefined,
        emoji: (0, string_coerce_js_1.readStringValue)(metadataObj.emoji),
        homepage: (0, string_coerce_js_1.readStringValue)(metadataObj.homepage),
        skillKey: (0, string_coerce_js_1.readStringValue)(metadataObj.skillKey),
        primaryEnv: (0, string_coerce_js_1.readStringValue)(metadataObj.primaryEnv),
        os: osRaw.length > 0 ? osRaw : undefined,
        requires: requires,
        install: install.length > 0 ? install : undefined,
    };
}
function resolveSkillInvocationPolicy(frontmatter) {
    return {
        userInvocable: (0, frontmatter_js_2.parseFrontmatterBool)((0, frontmatter_js_2.getFrontmatterString)(frontmatter, "user-invocable"), true),
        disableModelInvocation: (0, frontmatter_js_2.parseFrontmatterBool)((0, frontmatter_js_2.getFrontmatterString)(frontmatter, "disable-model-invocation"), false),
    };
}
function resolveSkillKey(skill, entry) {
    return entry?.metadata?.skillKey ?? skill.name;
}
