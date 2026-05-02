"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasBatchMode = hasBatchMode;
exports.hasRefBuilderOptions = hasRefBuilderOptions;
exports.hasProviderBuilderOptions = hasProviderBuilderOptions;
exports.parseBatchSource = parseBatchSource;
const node_fs_1 = __importDefault(require("node:fs"));
const json5_1 = __importDefault(require("json5"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
function hasBatchMode(opts) {
    return Boolean((0, string_coerce_js_1.normalizeOptionalString)(opts.batchJson) || (0, string_coerce_js_1.normalizeOptionalString)(opts.batchFile));
}
function hasRefBuilderOptions(opts) {
    return Boolean(opts.refProvider || opts.refSource || opts.refId);
}
function hasProviderBuilderOptions(opts) {
    return Boolean(opts.providerSource ||
        opts.providerAllowlist?.length ||
        opts.providerPath ||
        opts.providerMode ||
        opts.providerTimeoutMs ||
        opts.providerMaxBytes ||
        opts.providerCommand ||
        opts.providerArg?.length ||
        opts.providerNoOutputTimeoutMs ||
        opts.providerMaxOutputBytes ||
        opts.providerJsonOnly ||
        opts.providerEnv?.length ||
        opts.providerPassEnv?.length ||
        opts.providerTrustedDir?.length ||
        opts.providerAllowInsecurePath ||
        opts.providerAllowSymlinkCommand);
}
function parseJson5Raw(raw, label) {
    try {
        return json5_1.default.parse(raw);
    }
    catch (err) {
        throw new Error(`Failed to parse ${label}: ${String(err)}`, { cause: err });
    }
}
function parseBatchEntries(raw, sourceLabel) {
    const parsed = parseJson5Raw(raw, sourceLabel);
    if (!Array.isArray(parsed)) {
        throw new Error(`${sourceLabel} must be a JSON array.`);
    }
    const out = [];
    for (const [index, entry] of parsed.entries()) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
            throw new Error(`${sourceLabel}[${index}] must be an object.`);
        }
        const typed = entry;
        const path = (0, string_coerce_js_1.normalizeOptionalString)(typed.path) ?? "";
        if (!path) {
            throw new Error(`${sourceLabel}[${index}].path is required.`);
        }
        const hasValue = Object.prototype.hasOwnProperty.call(typed, "value");
        const hasRef = Object.prototype.hasOwnProperty.call(typed, "ref");
        const hasProvider = Object.prototype.hasOwnProperty.call(typed, "provider");
        const modeCount = Number(hasValue) + Number(hasRef) + Number(hasProvider);
        if (modeCount !== 1) {
            throw new Error(`${sourceLabel}[${index}] must include exactly one of: value, ref, provider.`);
        }
        out.push({
            path,
            ...(hasValue ? { value: typed.value } : {}),
            ...(hasRef ? { ref: typed.ref } : {}),
            ...(hasProvider ? { provider: typed.provider } : {}),
        });
    }
    return out;
}
function parseBatchSource(opts) {
    const batchJson = (0, string_coerce_js_1.normalizeOptionalString)(opts.batchJson);
    const batchFile = (0, string_coerce_js_1.normalizeOptionalString)(opts.batchFile);
    const hasInline = Boolean(batchJson);
    const hasFile = Boolean(batchFile);
    if (!hasInline && !hasFile) {
        return null;
    }
    if (hasInline && hasFile) {
        throw new Error("Use either --batch-json or --batch-file, not both.");
    }
    if (hasInline) {
        return parseBatchEntries(batchJson, "--batch-json");
    }
    const pathname = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(opts.batchFile) ?? "";
    if (!pathname) {
        throw new Error("--batch-file must not be empty.");
    }
    const raw = node_fs_1.default.readFileSync(pathname, "utf8");
    return parseBatchEntries(raw, "--batch-file");
}
