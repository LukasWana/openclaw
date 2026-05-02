"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__test__ = void 0;
exports.isPluginOwnedChannelHintPath = isPluginOwnedChannelHintPath;
exports.isSensitiveConfigPath = isSensitiveConfigPath;
exports.buildBaseHints = buildBaseHints;
exports.applySensitiveHints = applySensitiveHints;
exports.applySensitiveUrlHints = applySensitiveUrlHints;
exports.collectMatchingSchemaPaths = collectMatchingSchemaPaths;
exports.mapSensitivePaths = mapSensitivePaths;
const zod_1 = require("zod");
const subsystem_js_1 = require("../logging/subsystem.js");
const redact_sensitive_url_js_1 = require("../shared/net/redact-sensitive-url.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const schema_help_js_1 = require("./schema.help.js");
const schema_labels_js_1 = require("./schema.labels.js");
const schema_tags_js_1 = require("./schema.tags.js");
const zod_schema_sensitive_js_1 = require("./zod-schema.sensitive.js");
let log = null;
function getLog() {
    if (!log) {
        log = (0, subsystem_js_1.createSubsystemLogger)("config/schema");
    }
    return log;
}
const GROUP_LABELS = {
    wizard: "Wizard",
    update: "Update",
    cli: "CLI",
    diagnostics: "Diagnostics",
    logging: "Logging",
    gateway: "Gateway",
    nodeHost: "Node Host",
    agents: "Agents",
    tools: "Tools",
    bindings: "Bindings",
    audio: "Audio",
    models: "Models",
    messages: "Messages",
    commands: "Commands",
    session: "Session",
    cron: "Cron",
    hooks: "Hooks",
    ui: "UI",
    browser: "Browser",
    talk: "Talk",
    channels: "Messaging Channels",
    skills: "Skills",
    plugins: "Plugins",
    discovery: "Discovery",
    presence: "Presence",
    voicewake: "Voice Wake",
};
const GROUP_ORDER = {
    wizard: 20,
    update: 25,
    cli: 26,
    diagnostics: 27,
    gateway: 30,
    nodeHost: 35,
    agents: 40,
    tools: 50,
    bindings: 55,
    audio: 60,
    models: 70,
    messages: 80,
    commands: 85,
    session: 90,
    cron: 100,
    hooks: 110,
    ui: 120,
    browser: 130,
    talk: 140,
    channels: 150,
    skills: 200,
    plugins: 205,
    discovery: 210,
    presence: 220,
    voicewake: 230,
    logging: 900,
};
const FIELD_PLACEHOLDERS = {
    "gateway.remote.url": "ws://host:18789",
    "gateway.remote.tlsFingerprint": "sha256:ab12cd34…",
    "gateway.remote.sshTarget": "user@host",
    "gateway.controlUi.basePath": "/openclaw",
    "gateway.controlUi.root": "dist/control-ui",
    "gateway.controlUi.allowedOrigins": "https://control.example.com",
    "gateway.push.apns.relay.baseUrl": "https://relay.example.com",
    "channels.mattermost.baseUrl": "https://chat.example.com",
    "agents.list[].identity.avatar": "avatars/openclaw.png",
};
const CHANNEL_NAMESPACE_PREFIX = "channels.";
const CHANNEL_KERNEL_HINT_PREFIXES = ["channels.defaults", "channels.modelByChannel"];
function isKernelOwnedChannelHintPath(path) {
    if (path === "channels") {
        return true;
    }
    return CHANNEL_KERNEL_HINT_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}.`));
}
function isPluginOwnedChannelHintPath(path) {
    if (!path.startsWith(CHANNEL_NAMESPACE_PREFIX)) {
        return false;
    }
    return !isKernelOwnedChannelHintPath(path);
}
/**
 * Non-sensitive field names that happen to match sensitive patterns.
 * These are explicitly excluded from redaction (plugin config) and
 * warnings about not being marked sensitive (base config).
 */
const SENSITIVE_KEY_WHITELIST_SUFFIXES = [
    "maxtokens",
    "maxoutputtokens",
    "maxinputtokens",
    "maxcompletiontokens",
    "contexttokens",
    "totaltokens",
    "tokencount",
    "tokenlimit",
    "tokenbudget",
    "passwordFile",
];
const NORMALIZED_SENSITIVE_KEY_WHITELIST_SUFFIXES = SENSITIVE_KEY_WHITELIST_SUFFIXES.map((suffix) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(suffix));
const SENSITIVE_PATTERNS = [
    /token$/i,
    /password/i,
    /secret/i,
    /api.?key/i,
    /encrypt.?key/i,
    /private.?key/i,
    /serviceaccount(?:ref)?$/i,
];
function isWhitelistedSensitivePath(path) {
    const lowerPath = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(path);
    return NORMALIZED_SENSITIVE_KEY_WHITELIST_SUFFIXES.some((suffix) => lowerPath.endsWith(suffix));
}
function matchesSensitivePattern(path) {
    return SENSITIVE_PATTERNS.some((pattern) => pattern.test(path));
}
function isSensitiveConfigPath(path) {
    return !isWhitelistedSensitivePath(path) && matchesSensitivePattern(path);
}
function buildBaseHints() {
    const hints = {};
    for (const [group, label] of Object.entries(GROUP_LABELS)) {
        hints[group] = {
            label,
            group: label,
            order: GROUP_ORDER[group],
        };
    }
    for (const [path, label] of Object.entries(schema_labels_js_1.FIELD_LABELS)) {
        if (isPluginOwnedChannelHintPath(path)) {
            continue;
        }
        const current = hints[path];
        hints[path] = current ? { ...current, label } : { label };
    }
    for (const [path, help] of Object.entries(schema_help_js_1.FIELD_HELP)) {
        if (isPluginOwnedChannelHintPath(path)) {
            continue;
        }
        const current = hints[path];
        hints[path] = current ? { ...current, help } : { help };
    }
    for (const [path, placeholder] of Object.entries(FIELD_PLACEHOLDERS)) {
        if (isPluginOwnedChannelHintPath(path)) {
            continue;
        }
        const current = hints[path];
        hints[path] = current ? { ...current, placeholder } : { placeholder };
    }
    return (0, schema_tags_js_1.applyDerivedTags)(hints);
}
function applySensitiveHints(hints, allowedKeys) {
    const next = { ...hints };
    const keys = allowedKeys ? [...allowedKeys] : Object.keys(next);
    for (const key of keys) {
        const current = next[key];
        if (current?.sensitive !== undefined) {
            continue;
        }
        if (isSensitiveConfigPath(key)) {
            next[key] = { ...current, sensitive: true };
        }
    }
    return next;
}
function applySensitiveUrlHints(hints, allowedKeys) {
    const next = { ...hints };
    const keys = allowedKeys ? [...allowedKeys] : Object.keys(next);
    for (const key of keys) {
        if (!(0, redact_sensitive_url_js_1.isSensitiveUrlConfigPath)(key)) {
            continue;
        }
        const current = next[key];
        const tags = new Set(current?.tags ?? []);
        tags.add(redact_sensitive_url_js_1.SENSITIVE_URL_HINT_TAG);
        next[key] = {
            ...current,
            tags: [...tags],
        };
    }
    return next;
}
function collectMatchingSchemaPaths(schema, path, matchesPath, paths = new Set()) {
    let currentSchema = schema;
    while (isUnwrappable(currentSchema)) {
        currentSchema = currentSchema.unwrap();
    }
    if (path && matchesPath(path)) {
        paths.add(path);
    }
    if (currentSchema instanceof zod_1.z.ZodObject) {
        const shape = currentSchema.shape;
        for (const key in shape) {
            const nextPath = path ? `${path}.${key}` : key;
            collectMatchingSchemaPaths(shape[key], nextPath, matchesPath, paths);
        }
        const catchallSchema = currentSchema._def.catchall;
        if (catchallSchema && !(catchallSchema instanceof zod_1.z.ZodNever)) {
            const nextPath = path ? `${path}.*` : "*";
            collectMatchingSchemaPaths(catchallSchema, nextPath, matchesPath, paths);
        }
    }
    else if (currentSchema instanceof zod_1.z.ZodArray) {
        const nextPath = path ? `${path}[]` : "[]";
        collectMatchingSchemaPaths(currentSchema.element, nextPath, matchesPath, paths);
    }
    else if (currentSchema instanceof zod_1.z.ZodRecord) {
        const nextPath = path ? `${path}.*` : "*";
        collectMatchingSchemaPaths(currentSchema._def.valueType, nextPath, matchesPath, paths);
    }
    else if (currentSchema instanceof zod_1.z.ZodUnion ||
        currentSchema instanceof zod_1.z.ZodDiscriminatedUnion) {
        for (const option of currentSchema.options) {
            collectMatchingSchemaPaths(option, path, matchesPath, paths);
        }
    }
    else if (currentSchema instanceof zod_1.z.ZodIntersection) {
        collectMatchingSchemaPaths(currentSchema._def.left, path, matchesPath, paths);
        collectMatchingSchemaPaths(currentSchema._def.right, path, matchesPath, paths);
    }
    return paths;
}
function isUnwrappable(object) {
    return (!!object &&
        typeof object === "object" &&
        "unwrap" in object &&
        typeof object.unwrap === "function" &&
        !(object instanceof zod_1.z.ZodArray));
}
function mapSensitivePaths(schema, path, hints) {
    let next = { ...hints };
    let currentSchema = schema;
    let isSensitive = zod_schema_sensitive_js_1.sensitive.has(currentSchema);
    while (isUnwrappable(currentSchema)) {
        currentSchema = currentSchema.unwrap();
        isSensitive || (isSensitive = zod_schema_sensitive_js_1.sensitive.has(currentSchema));
    }
    if (isSensitive) {
        next[path] = { ...next[path], sensitive: true };
    }
    else if (isSensitiveConfigPath(path) && !next[path]?.sensitive) {
        getLog().debug(`possibly sensitive key found: (${path})`);
    }
    if (currentSchema instanceof zod_1.z.ZodObject) {
        const shape = currentSchema.shape;
        for (const key in shape) {
            const nextPath = path ? `${path}.${key}` : key;
            next = mapSensitivePaths(shape[key], nextPath, next);
        }
        const catchallSchema = currentSchema._def.catchall;
        if (catchallSchema && !(catchallSchema instanceof zod_1.z.ZodNever)) {
            const nextPath = path ? `${path}.*` : "*";
            next = mapSensitivePaths(catchallSchema, nextPath, next);
        }
    }
    else if (currentSchema instanceof zod_1.z.ZodArray) {
        const nextPath = path ? `${path}[]` : "[]";
        next = mapSensitivePaths(currentSchema.element, nextPath, next);
    }
    else if (currentSchema instanceof zod_1.z.ZodRecord) {
        const nextPath = path ? `${path}.*` : "*";
        next = mapSensitivePaths(currentSchema._def.valueType, nextPath, next);
    }
    else if (currentSchema instanceof zod_1.z.ZodUnion ||
        currentSchema instanceof zod_1.z.ZodDiscriminatedUnion) {
        for (const option of currentSchema.options) {
            next = mapSensitivePaths(option, path, next);
        }
    }
    else if (currentSchema instanceof zod_1.z.ZodIntersection) {
        next = mapSensitivePaths(currentSchema._def.left, path, next);
        next = mapSensitivePaths(currentSchema._def.right, path, next);
    }
    return next;
}
/** @internal */
exports.__test__ = {
    collectMatchingSchemaPaths,
    mapSensitivePaths,
};
