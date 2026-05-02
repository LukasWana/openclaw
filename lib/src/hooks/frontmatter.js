"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseFrontmatter = parseFrontmatter;
exports.resolveOpenClawMetadata = resolveOpenClawMetadata;
exports.resolveHookInvocationPolicy = resolveHookInvocationPolicy;
exports.resolveHookKey = resolveHookKey;
const frontmatter_js_1 = require("../markdown/frontmatter.js");
const frontmatter_js_2 = require("../shared/frontmatter.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function parseFrontmatter(content) {
    return (0, frontmatter_js_1.parseFrontmatterBlock)(content);
}
function parseInstallSpec(input) {
    const parsed = (0, frontmatter_js_2.parseOpenClawManifestInstallBase)(input, ["bundled", "npm", "git"]);
    if (!parsed) {
        return undefined;
    }
    const { raw } = parsed;
    const spec = (0, frontmatter_js_2.applyOpenClawManifestInstallCommonFields)({
        kind: parsed.kind,
    }, parsed);
    if (typeof raw.package === "string") {
        spec.package = raw.package;
    }
    if (typeof raw.repository === "string") {
        spec.repository = raw.repository;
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
    const eventsRaw = (0, frontmatter_js_2.normalizeStringList)(metadataObj.events);
    return {
        always: typeof metadataObj.always === "boolean" ? metadataObj.always : undefined,
        emoji: (0, string_coerce_js_1.readStringValue)(metadataObj.emoji),
        homepage: (0, string_coerce_js_1.readStringValue)(metadataObj.homepage),
        hookKey: (0, string_coerce_js_1.readStringValue)(metadataObj.hookKey),
        export: (0, string_coerce_js_1.readStringValue)(metadataObj.export),
        os: osRaw.length > 0 ? osRaw : undefined,
        events: eventsRaw.length > 0 ? eventsRaw : [],
        requires: requires,
        install: install.length > 0 ? install : undefined,
    };
}
function resolveHookInvocationPolicy(frontmatter) {
    return {
        enabled: (0, frontmatter_js_2.parseFrontmatterBool)((0, frontmatter_js_2.getFrontmatterString)(frontmatter, "enabled"), true),
    };
}
function resolveHookKey(hookName, entry) {
    return entry?.metadata?.hookKey ?? hookName;
}
