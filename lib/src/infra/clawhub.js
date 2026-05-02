"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClawHubRequestError = exports.parseClawHubPluginSpec = void 0;
exports.resolveClawHubAuthToken = resolveClawHubAuthToken;
exports.resolveClawHubBaseUrl = resolveClawHubBaseUrl;
exports.formatSha256Integrity = formatSha256Integrity;
exports.normalizeClawHubSha256Integrity = normalizeClawHubSha256Integrity;
exports.normalizeClawHubSha256Hex = normalizeClawHubSha256Hex;
exports.fetchClawHubPackageDetail = fetchClawHubPackageDetail;
exports.fetchClawHubPackageVersion = fetchClawHubPackageVersion;
exports.searchClawHubPackages = searchClawHubPackages;
exports.searchClawHubSkills = searchClawHubSkills;
exports.fetchClawHubSkillDetail = fetchClawHubSkillDetail;
exports.listClawHubSkills = listClawHubSkills;
exports.downloadClawHubPackageArchive = downloadClawHubPackageArchive;
exports.downloadClawHubSkillArchive = downloadClawHubSkillArchive;
exports.resolveLatestVersionFromPackage = resolveLatestVersionFromPackage;
exports.isClawHubFamilySkill = isClawHubFamilySkill;
exports.satisfiesPluginApiRange = satisfiesPluginApiRange;
exports.satisfiesGatewayMinimum = satisfiesGatewayMinimum;
const node_crypto_1 = require("node:crypto");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const runtime_guard_js_1 = require("./runtime-guard.js");
const semver_compare_js_1 = require("./semver-compare.js");
const temp_download_js_1 = require("./temp-download.js");
var clawhub_spec_js_1 = require("./clawhub-spec.js");
Object.defineProperty(exports, "parseClawHubPluginSpec", { enumerable: true, get: function () { return clawhub_spec_js_1.parseClawHubPluginSpec; } });
const DEFAULT_CLAWHUB_URL = "https://clawhub.ai";
const DEFAULT_FETCH_TIMEOUT_MS = 30000;
class ClawHubRequestError extends Error {
    constructor(params) {
        super(`ClawHub ${params.path} failed (${params.status}): ${params.body}`);
        this.name = "ClawHubRequestError";
        this.status = params.status;
        this.requestPath = params.path;
        this.responseBody = params.body;
    }
}
exports.ClawHubRequestError = ClawHubRequestError;
function normalizeBaseUrl(baseUrl) {
    const envValue = (0, string_coerce_js_1.normalizeOptionalString)(process.env.OPENCLAW_CLAWHUB_URL) ||
        (0, string_coerce_js_1.normalizeOptionalString)(process.env.CLAWHUB_URL) ||
        DEFAULT_CLAWHUB_URL;
    const value = ((0, string_coerce_js_1.normalizeOptionalString)(baseUrl) || envValue).replace(/\/+$/, "");
    return value || DEFAULT_CLAWHUB_URL;
}
function extractTokenFromClawHubConfig(value) {
    if (!value || typeof value !== "object") {
        return undefined;
    }
    const record = value;
    return ((0, string_coerce_js_1.normalizeOptionalString)(record.accessToken) ??
        (0, string_coerce_js_1.normalizeOptionalString)(record.authToken) ??
        (0, string_coerce_js_1.normalizeOptionalString)(record.apiToken) ??
        (0, string_coerce_js_1.normalizeOptionalString)(record.token) ??
        extractTokenFromClawHubConfig(record.auth) ??
        extractTokenFromClawHubConfig(record.session) ??
        extractTokenFromClawHubConfig(record.credentials) ??
        extractTokenFromClawHubConfig(record.user));
}
function resolveClawHubConfigPaths() {
    const explicit = (0, string_coerce_js_1.normalizeOptionalString)(process.env.OPENCLAW_CLAWHUB_CONFIG_PATH) ||
        (0, string_coerce_js_1.normalizeOptionalString)(process.env.CLAWHUB_CONFIG_PATH) ||
        (0, string_coerce_js_1.normalizeOptionalString)(process.env.CLAWDHUB_CONFIG_PATH); // legacy misspelling from older clawhub CLI builds; keep for back-compat
    if (explicit) {
        return [explicit];
    }
    const xdgConfigHome = (0, string_coerce_js_1.normalizeOptionalString)(process.env.XDG_CONFIG_HOME);
    const configHome = xdgConfigHome && xdgConfigHome.length > 0 ? xdgConfigHome : node_path_1.default.join(node_os_1.default.homedir(), ".config");
    const xdgPath = node_path_1.default.join(configHome, "clawhub", "config.json");
    if (process.platform === "darwin") {
        return [
            node_path_1.default.join(node_os_1.default.homedir(), "Library", "Application Support", "clawhub", "config.json"),
            xdgPath,
        ];
    }
    return [xdgPath];
}
async function resolveClawHubAuthToken() {
    const envToken = (0, string_coerce_js_1.normalizeOptionalString)(process.env.OPENCLAW_CLAWHUB_TOKEN) ||
        (0, string_coerce_js_1.normalizeOptionalString)(process.env.CLAWHUB_TOKEN) ||
        (0, string_coerce_js_1.normalizeOptionalString)(process.env.CLAWHUB_AUTH_TOKEN);
    if (envToken) {
        return envToken;
    }
    for (const configPath of resolveClawHubConfigPaths()) {
        try {
            const raw = await promises_1.default.readFile(configPath, "utf8");
            const token = extractTokenFromClawHubConfig(JSON.parse(raw));
            if (token) {
                return token;
            }
        }
        catch {
            // Try the next candidate path.
        }
    }
    return undefined;
}
function compareSemver(left, right) {
    return (0, semver_compare_js_1.compareComparableSemver)((0, semver_compare_js_1.parseComparableSemver)(left), (0, semver_compare_js_1.parseComparableSemver)(right));
}
function upperBoundForCaret(version) {
    const parsed = (0, semver_compare_js_1.parseComparableSemver)(version);
    if (!parsed) {
        return null;
    }
    if (parsed.major > 0) {
        return `${parsed.major + 1}.0.0`;
    }
    if (parsed.minor > 0) {
        return `0.${parsed.minor + 1}.0`;
    }
    return `0.0.${parsed.patch + 1}`;
}
function satisfiesComparator(version, token) {
    const trimmed = token.trim();
    if (!trimmed) {
        return true;
    }
    if (trimmed.startsWith("^")) {
        const base = trimmed.slice(1).trim();
        const upperBound = upperBoundForCaret(base);
        const lowerCmp = compareSemver(version, base);
        const upperCmp = upperBound ? compareSemver(version, upperBound) : null;
        return lowerCmp != null && upperCmp != null && lowerCmp >= 0 && upperCmp < 0;
    }
    const match = /^(>=|<=|>|<|=)?\s*(.+)$/.exec(trimmed);
    if (!match) {
        return false;
    }
    const operator = match[1] ?? "=";
    const target = match[2]?.trim();
    if (!target) {
        return false;
    }
    const cmp = compareSemver(version, target);
    if (cmp == null) {
        return false;
    }
    switch (operator) {
        case ">=":
            return cmp >= 0;
        case "<=":
            return cmp <= 0;
        case ">":
            return cmp > 0;
        case "<":
            return cmp < 0;
        case "=":
        default:
            return cmp === 0;
    }
}
function satisfiesSemverRange(version, range) {
    const tokens = range
        .trim()
        .split(/\s+/)
        .map((token) => token.trim())
        .filter(Boolean);
    if (tokens.length === 0) {
        return false;
    }
    return tokens.every((token) => satisfiesComparator(version, token));
}
function buildUrl(params) {
    const url = new URL(params.path, `${normalizeBaseUrl(params.baseUrl)}/`);
    for (const [key, value] of Object.entries(params.search ?? {})) {
        if (!value) {
            continue;
        }
        url.searchParams.set(key, value);
    }
    return url;
}
async function clawhubRequest(params) {
    const url = buildUrl(params);
    const token = (0, string_coerce_js_1.normalizeOptionalString)(params.token) || (await resolveClawHubAuthToken());
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new Error(`ClawHub request timed out after ${params.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS}ms`)), params.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS);
    try {
        const response = await (params.fetchImpl ?? fetch)(url, {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            signal: controller.signal,
        });
        return { response, url };
    }
    finally {
        clearTimeout(timeout);
    }
}
async function readErrorBody(response) {
    try {
        const text = (await response.text()).trim();
        return text || response.statusText || `HTTP ${response.status}`;
    }
    catch {
        return response.statusText || `HTTP ${response.status}`;
    }
}
async function fetchJson(params) {
    const { response, url } = await clawhubRequest(params);
    if (!response.ok) {
        throw new ClawHubRequestError({
            path: url.pathname,
            status: response.status,
            body: await readErrorBody(response),
        });
    }
    return (await response.json());
}
function resolveClawHubBaseUrl(baseUrl) {
    return normalizeBaseUrl(baseUrl);
}
function formatSha256Integrity(bytes) {
    const digest = (0, node_crypto_1.createHash)("sha256").update(bytes).digest("base64");
    return `sha256-${digest}`;
}
function normalizeClawHubSha256Integrity(value) {
    const trimmed = value.trim();
    if (!trimmed) {
        return null;
    }
    const prefixedBase64 = /^sha256-([A-Za-z0-9+/]+={0,1})$/.exec(trimmed);
    if (prefixedBase64?.[1]) {
        try {
            const decoded = Buffer.from(prefixedBase64[1], "base64");
            if (decoded.length === 32) {
                return `sha256-${decoded.toString("base64")}`;
            }
        }
        catch {
            return null;
        }
        return null;
    }
    const prefixedHex = /^sha256:([A-Fa-f0-9]{64})$/.exec(trimmed);
    if (prefixedHex?.[1]) {
        return `sha256-${Buffer.from(prefixedHex[1], "hex").toString("base64")}`;
    }
    if (/^[A-Fa-f0-9]{64}$/.test(trimmed)) {
        return `sha256-${Buffer.from(trimmed, "hex").toString("base64")}`;
    }
    return null;
}
function normalizeClawHubSha256Hex(value) {
    const trimmed = value.trim();
    if (!/^[A-Fa-f0-9]{64}$/.test(trimmed)) {
        return null;
    }
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
}
async function fetchClawHubPackageDetail(params) {
    return await fetchJson({
        baseUrl: params.baseUrl,
        path: `/api/v1/packages/${encodeURIComponent(params.name)}`,
        token: params.token,
        timeoutMs: params.timeoutMs,
        fetchImpl: params.fetchImpl,
    });
}
async function fetchClawHubPackageVersion(params) {
    return await fetchJson({
        baseUrl: params.baseUrl,
        path: `/api/v1/packages/${encodeURIComponent(params.name)}/versions/${encodeURIComponent(params.version)}`,
        token: params.token,
        timeoutMs: params.timeoutMs,
        fetchImpl: params.fetchImpl,
    });
}
async function searchClawHubPackages(params) {
    const result = await fetchJson({
        baseUrl: params.baseUrl,
        path: "/api/v1/packages/search",
        token: params.token,
        timeoutMs: params.timeoutMs,
        fetchImpl: params.fetchImpl,
        search: {
            q: params.query.trim(),
            family: params.family,
            limit: params.limit ? String(params.limit) : undefined,
        },
    });
    return result.results ?? [];
}
async function searchClawHubSkills(params) {
    const result = await fetchJson({
        baseUrl: params.baseUrl,
        path: "/api/v1/search",
        token: params.token,
        timeoutMs: params.timeoutMs,
        fetchImpl: params.fetchImpl,
        search: {
            q: params.query.trim(),
            limit: params.limit ? String(params.limit) : undefined,
        },
    });
    return result.results ?? [];
}
async function fetchClawHubSkillDetail(params) {
    return await fetchJson({
        baseUrl: params.baseUrl,
        path: `/api/v1/skills/${encodeURIComponent(params.slug)}`,
        token: params.token,
        timeoutMs: params.timeoutMs,
        fetchImpl: params.fetchImpl,
    });
}
async function listClawHubSkills(params) {
    return await fetchJson({
        baseUrl: params.baseUrl,
        path: "/api/v1/skills",
        token: params.token,
        timeoutMs: params.timeoutMs,
        fetchImpl: params.fetchImpl,
        search: {
            limit: params.limit ? String(params.limit) : undefined,
        },
    });
}
async function downloadClawHubPackageArchive(params) {
    const search = params.version
        ? { version: params.version }
        : params.tag
            ? { tag: params.tag }
            : undefined;
    const { response, url } = await clawhubRequest({
        baseUrl: params.baseUrl,
        path: `/api/v1/packages/${encodeURIComponent(params.name)}/download`,
        search,
        token: params.token,
        timeoutMs: params.timeoutMs,
        fetchImpl: params.fetchImpl,
    });
    if (!response.ok) {
        throw new ClawHubRequestError({
            path: url.pathname,
            status: response.status,
            body: await readErrorBody(response),
        });
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    const target = await (0, temp_download_js_1.createTempDownloadTarget)({
        prefix: "openclaw-clawhub-package",
        fileName: `${params.name}.zip`,
        tmpDir: node_os_1.default.tmpdir(),
    });
    await promises_1.default.writeFile(target.path, bytes);
    return {
        archivePath: target.path,
        integrity: formatSha256Integrity(bytes),
        cleanup: target.cleanup,
    };
}
async function downloadClawHubSkillArchive(params) {
    const { response, url } = await clawhubRequest({
        baseUrl: params.baseUrl,
        path: "/api/v1/download",
        token: params.token,
        timeoutMs: params.timeoutMs,
        fetchImpl: params.fetchImpl,
        search: {
            slug: params.slug,
            version: params.version,
            tag: params.version ? undefined : params.tag,
        },
    });
    if (!response.ok) {
        throw new ClawHubRequestError({
            path: url.pathname,
            status: response.status,
            body: await readErrorBody(response),
        });
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    const target = await (0, temp_download_js_1.createTempDownloadTarget)({
        prefix: "openclaw-clawhub-skill",
        fileName: `${params.slug}.zip`,
        tmpDir: node_os_1.default.tmpdir(),
    });
    await promises_1.default.writeFile(target.path, bytes);
    return {
        archivePath: target.path,
        integrity: formatSha256Integrity(bytes),
        cleanup: target.cleanup,
    };
}
function resolveLatestVersionFromPackage(detail) {
    return detail.package?.latestVersion ?? detail.package?.tags?.latest ?? null;
}
function isClawHubFamilySkill(detail) {
    if ("package" in detail) {
        return detail.package?.family === "skill";
    }
    return Boolean(detail.skill);
}
function satisfiesPluginApiRange(pluginApiVersion, pluginApiRange) {
    if (!pluginApiRange) {
        return true;
    }
    return satisfiesSemverRange(pluginApiVersion, pluginApiRange);
}
function satisfiesGatewayMinimum(currentVersion, minGatewayVersion) {
    if (!minGatewayVersion) {
        return true;
    }
    const current = (0, runtime_guard_js_1.parseSemver)(currentVersion);
    const minimum = (0, runtime_guard_js_1.parseSemver)(minGatewayVersion);
    if (!current || !minimum) {
        return false;
    }
    return (0, runtime_guard_js_1.isAtLeast)(current, minimum);
}
