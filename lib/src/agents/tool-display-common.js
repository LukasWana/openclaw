"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveExecDetail = void 0;
exports.normalizeToolName = normalizeToolName;
exports.defaultTitle = defaultTitle;
exports.normalizeVerb = normalizeVerb;
exports.resolveActionArg = resolveActionArg;
exports.resolveToolVerbAndDetailForArgs = resolveToolVerbAndDetailForArgs;
exports.coerceDisplayValue = coerceDisplayValue;
exports.lookupValueByPath = lookupValueByPath;
exports.formatDetailKey = formatDetailKey;
exports.resolvePathArg = resolvePathArg;
exports.resolveReadDetail = resolveReadDetail;
exports.resolveWriteDetail = resolveWriteDetail;
exports.resolveWebSearchDetail = resolveWebSearchDetail;
exports.resolveWebFetchDetail = resolveWebFetchDetail;
exports.resolveActionSpec = resolveActionSpec;
exports.resolveDetailFromKeys = resolveDetailFromKeys;
exports.resolveToolVerbAndDetail = resolveToolVerbAndDetail;
exports.formatToolDetailText = formatToolDetailText;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const tool_display_exec_js_1 = require("./tool-display-exec.js");
Object.defineProperty(exports, "resolveExecDetail", { enumerable: true, get: function () { return tool_display_exec_js_1.resolveExecDetail; } });
const tool_display_record_js_1 = require("./tool-display-record.js");
function normalizeToolName(name) {
    return (name ?? "tool").trim();
}
function defaultTitle(name) {
    const cleaned = name.replace(/_/g, " ").trim();
    if (!cleaned) {
        return "Tool";
    }
    return cleaned
        .split(/\s+/)
        .map((part) => part.length <= 2 && part.toUpperCase() === part
        ? part
        : `${part.at(0)?.toUpperCase() ?? ""}${part.slice(1)}`)
        .join(" ");
}
function normalizeVerb(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return undefined;
    }
    return trimmed.replace(/_/g, " ");
}
function resolveActionArg(args) {
    if (!args || typeof args !== "object") {
        return undefined;
    }
    const actionRaw = args.action;
    if (typeof actionRaw !== "string") {
        return undefined;
    }
    const action = (0, string_coerce_js_1.normalizeOptionalString)(actionRaw);
    return action || undefined;
}
function resolveToolVerbAndDetailForArgs(params) {
    return resolveToolVerbAndDetail({
        toolKey: params.toolKey,
        args: params.args,
        meta: params.meta,
        action: resolveActionArg(params.args),
        spec: params.spec,
        fallbackDetailKeys: params.fallbackDetailKeys,
        detailMode: params.detailMode,
        detailCoerce: params.detailCoerce,
        detailMaxEntries: params.detailMaxEntries,
        detailFormatKey: params.detailFormatKey,
    });
}
function coerceDisplayValue(value, opts = {}) {
    const maxStringChars = opts.maxStringChars ?? 160;
    const maxArrayEntries = opts.maxArrayEntries ?? 3;
    if (value === null || value === undefined) {
        return undefined;
    }
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed) {
            return undefined;
        }
        const firstLine = (0, string_coerce_js_1.normalizeOptionalString)(trimmed.split(/\r?\n/)[0]) ?? "";
        if (!firstLine) {
            return undefined;
        }
        if (firstLine.length > maxStringChars) {
            return `${firstLine.slice(0, Math.max(0, maxStringChars - 3))}…`;
        }
        return firstLine;
    }
    if (typeof value === "boolean") {
        if (!value && !opts.includeFalse) {
            return undefined;
        }
        return value ? "true" : "false";
    }
    if (typeof value === "number") {
        if (!Number.isFinite(value)) {
            return opts.includeNonFinite ? String(value) : undefined;
        }
        if (value === 0 && !opts.includeZero) {
            return undefined;
        }
        return String(value);
    }
    if (Array.isArray(value)) {
        const values = value
            .map((item) => coerceDisplayValue(item, opts))
            .filter((item) => Boolean(item));
        if (values.length === 0) {
            return undefined;
        }
        const preview = values.slice(0, maxArrayEntries).join(", ");
        return values.length > maxArrayEntries ? `${preview}…` : preview;
    }
    return undefined;
}
function lookupValueByPath(args, path) {
    if (!args || typeof args !== "object") {
        return undefined;
    }
    let current = args;
    for (const segment of path.split(".")) {
        if (!segment) {
            return undefined;
        }
        if (!current || typeof current !== "object") {
            return undefined;
        }
        const record = current;
        current = record[segment];
    }
    return current;
}
function formatDetailKey(raw, overrides = {}) {
    const segments = raw.split(".").filter(Boolean);
    const last = segments.at(-1) ?? raw;
    const override = overrides[last];
    if (override) {
        return override;
    }
    const cleaned = last.replace(/_/g, " ").replace(/-/g, " ");
    const spaced = cleaned.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(spaced) || (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(last);
}
function resolvePathArg(args) {
    const record = (0, tool_display_record_js_1.asRecord)(args);
    if (!record) {
        return undefined;
    }
    for (const candidate of [record.path, record.file_path, record.filePath]) {
        if (typeof candidate !== "string") {
            continue;
        }
        const trimmed = candidate.trim();
        if (trimmed) {
            return trimmed;
        }
    }
    return undefined;
}
function resolveReadDetail(args) {
    const record = (0, tool_display_record_js_1.asRecord)(args);
    if (!record) {
        return undefined;
    }
    const path = resolvePathArg(record);
    if (!path) {
        return undefined;
    }
    const offsetRaw = typeof record.offset === "number" && Number.isFinite(record.offset)
        ? Math.floor(record.offset)
        : undefined;
    const limitRaw = typeof record.limit === "number" && Number.isFinite(record.limit)
        ? Math.floor(record.limit)
        : undefined;
    const offset = offsetRaw !== undefined ? Math.max(1, offsetRaw) : undefined;
    const limit = limitRaw !== undefined ? Math.max(1, limitRaw) : undefined;
    if (offset !== undefined && limit !== undefined) {
        const unit = limit === 1 ? "line" : "lines";
        return `${unit} ${offset}-${offset + limit - 1} from ${path}`;
    }
    if (offset !== undefined) {
        return `from line ${offset} in ${path}`;
    }
    if (limit !== undefined) {
        const unit = limit === 1 ? "line" : "lines";
        return `first ${limit} ${unit} of ${path}`;
    }
    return `from ${path}`;
}
function resolveWriteDetail(toolKey, args) {
    const record = (0, tool_display_record_js_1.asRecord)(args);
    if (!record) {
        return undefined;
    }
    const path = resolvePathArg(record) ?? (0, string_coerce_js_1.normalizeOptionalString)(record.url);
    if (!path) {
        return undefined;
    }
    if (toolKey === "attach") {
        return `from ${path}`;
    }
    const destinationPrefix = toolKey === "edit" ? "in" : "to";
    const content = typeof record.content === "string"
        ? record.content
        : typeof record.newText === "string"
            ? record.newText
            : typeof record.new_string === "string"
                ? record.new_string
                : undefined;
    if (content && content.length > 0) {
        return `${destinationPrefix} ${path} (${content.length} chars)`;
    }
    return `${destinationPrefix} ${path}`;
}
function resolveWebSearchDetail(args) {
    const record = (0, tool_display_record_js_1.asRecord)(args);
    if (!record) {
        return undefined;
    }
    const query = (0, string_coerce_js_1.normalizeOptionalString)(record.query);
    const count = typeof record.count === "number" && Number.isFinite(record.count) && record.count > 0
        ? Math.floor(record.count)
        : undefined;
    if (!query) {
        return undefined;
    }
    return count !== undefined ? `for "${query}" (top ${count})` : `for "${query}"`;
}
function resolveWebFetchDetail(args) {
    const record = (0, tool_display_record_js_1.asRecord)(args);
    if (!record) {
        return undefined;
    }
    const url = (0, string_coerce_js_1.normalizeOptionalString)(record.url);
    if (!url) {
        return undefined;
    }
    const mode = (0, string_coerce_js_1.normalizeOptionalString)(record.extractMode);
    const maxChars = typeof record.maxChars === "number" && Number.isFinite(record.maxChars) && record.maxChars > 0
        ? Math.floor(record.maxChars)
        : undefined;
    const suffix = [
        mode ? `mode ${mode}` : undefined,
        maxChars !== undefined ? `max ${maxChars} chars` : undefined,
    ]
        .filter((value) => Boolean(value))
        .join(", ");
    return suffix ? `from ${url} (${suffix})` : `from ${url}`;
}
function resolveActionSpec(spec, action) {
    if (!spec || !action) {
        return undefined;
    }
    return spec.actions?.[action] ?? undefined;
}
function resolveDetailFromKeys(args, keys, opts) {
    if (opts.mode === "first") {
        for (const key of keys) {
            const value = lookupValueByPath(args, key);
            const display = coerceDisplayValue(value, opts.coerce);
            if (display) {
                return display;
            }
        }
        return undefined;
    }
    const entries = [];
    for (const key of keys) {
        const value = lookupValueByPath(args, key);
        const display = coerceDisplayValue(value, opts.coerce);
        if (!display) {
            continue;
        }
        entries.push({ label: opts.formatKey ? opts.formatKey(key) : key, value: display });
    }
    if (entries.length === 0) {
        return undefined;
    }
    if (entries.length === 1) {
        return entries[0].value;
    }
    const seen = new Set();
    const unique = [];
    for (const entry of entries) {
        const token = `${entry.label}:${entry.value}`;
        if (seen.has(token)) {
            continue;
        }
        seen.add(token);
        unique.push(entry);
    }
    if (unique.length === 0) {
        return undefined;
    }
    return unique
        .slice(0, opts.maxEntries ?? 8)
        .map((entry) => `${entry.label} ${entry.value}`)
        .join(" · ");
}
function resolveToolVerbAndDetail(params) {
    const actionSpec = resolveActionSpec(params.spec, params.action);
    const fallbackVerb = params.toolKey === "web_search"
        ? "search"
        : params.toolKey === "web_fetch"
            ? "fetch"
            : params.toolKey.replace(/_/g, " ").replace(/\./g, " ");
    const verb = normalizeVerb(actionSpec?.label ?? params.action ?? fallbackVerb);
    let detail;
    if (params.toolKey === "exec") {
        detail = (0, tool_display_exec_js_1.resolveExecDetail)(params.args);
    }
    if (!detail && params.toolKey === "read") {
        detail = resolveReadDetail(params.args);
    }
    if (!detail &&
        (params.toolKey === "write" || params.toolKey === "edit" || params.toolKey === "attach")) {
        detail = resolveWriteDetail(params.toolKey, params.args);
    }
    if (!detail && params.toolKey === "web_search") {
        detail = resolveWebSearchDetail(params.args);
    }
    if (!detail && params.toolKey === "web_fetch") {
        detail = resolveWebFetchDetail(params.args);
    }
    const detailKeys = actionSpec?.detailKeys ?? params.spec?.detailKeys ?? params.fallbackDetailKeys ?? [];
    if (!detail && detailKeys.length > 0) {
        detail = resolveDetailFromKeys(params.args, detailKeys, {
            mode: params.detailMode,
            coerce: params.detailCoerce,
            maxEntries: params.detailMaxEntries,
            formatKey: params.detailFormatKey,
        });
    }
    if (!detail && params.meta) {
        detail = params.meta;
    }
    return { verb, detail };
}
function formatToolDetailText(detail, opts = {}) {
    if (!detail) {
        return undefined;
    }
    const normalized = detail.includes(" · ")
        ? detail
            .split(" · ")
            .map((part) => part.trim())
            .filter((part) => part.length > 0)
            .join(", ")
        : detail;
    if (!normalized) {
        return undefined;
    }
    return opts.prefixWithWith ? `with ${normalized}` : normalized;
}
