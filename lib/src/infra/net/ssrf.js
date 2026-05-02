"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SsrFBlockedError = void 0;
exports.normalizeHostnameAllowlist = normalizeHostnameAllowlist;
exports.isPrivateNetworkAllowedByPolicy = isPrivateNetworkAllowedByPolicy;
exports.isHostnameAllowedByPattern = isHostnameAllowedByPattern;
exports.matchesHostnameAllowlist = matchesHostnameAllowlist;
exports.isPrivateIpAddress = isPrivateIpAddress;
exports.isBlockedHostname = isBlockedHostname;
exports.isBlockedHostnameOrIp = isBlockedHostnameOrIp;
exports.createPinnedLookup = createPinnedLookup;
exports.resolvePinnedHostnameWithPolicy = resolvePinnedHostnameWithPolicy;
exports.assertHostnameAllowedWithPolicy = assertHostnameAllowedWithPolicy;
exports.resolvePinnedHostname = resolvePinnedHostname;
exports.createPinnedDispatcher = createPinnedDispatcher;
exports.closeDispatcher = closeDispatcher;
exports.assertPublicHostname = assertPublicHostname;
const node_dns_1 = require("node:dns");
const promises_1 = require("node:dns/promises");
const ip_js_1 = require("../../shared/net/ip.js");
const hostname_js_1 = require("./hostname.js");
const undici_runtime_js_1 = require("./undici-runtime.js");
class SsrFBlockedError extends Error {
    constructor(message) {
        super(message);
        this.name = "SsrFBlockedError";
    }
}
exports.SsrFBlockedError = SsrFBlockedError;
const BLOCKED_HOSTNAMES = new Set([
    "localhost",
    "localhost.localdomain",
    "metadata.google.internal",
]);
function normalizeHostnameSet(values) {
    if (!values || values.length === 0) {
        return new Set();
    }
    return new Set(values.map((value) => (0, hostname_js_1.normalizeHostname)(value)).filter(Boolean));
}
function normalizeHostnameAllowlist(values) {
    if (!values || values.length === 0) {
        return [];
    }
    return Array.from(new Set(values
        .map((value) => (0, hostname_js_1.normalizeHostname)(value))
        .filter((value) => value !== "*" && value !== "*." && value.length > 0)));
}
function isPrivateNetworkAllowedByPolicy(policy) {
    return policy?.dangerouslyAllowPrivateNetwork === true || policy?.allowPrivateNetwork === true;
}
function shouldSkipPrivateNetworkChecks(hostname, policy) {
    return (isPrivateNetworkAllowedByPolicy(policy) ||
        normalizeHostnameSet(policy?.allowedHostnames).has(hostname));
}
function resolveIpv4SpecialUseBlockOptions(policy) {
    return {
        allowRfc2544BenchmarkRange: policy?.allowRfc2544BenchmarkRange === true,
    };
}
function isHostnameAllowedByPattern(hostname, pattern) {
    if (pattern.startsWith("*.")) {
        const suffix = pattern.slice(2);
        if (!suffix || hostname === suffix) {
            return false;
        }
        return hostname.endsWith(`.${suffix}`);
    }
    return hostname === pattern;
}
function matchesHostnameAllowlist(hostname, allowlist) {
    if (allowlist.length === 0) {
        return true;
    }
    return allowlist.some((pattern) => isHostnameAllowedByPattern(hostname, pattern));
}
function looksLikeUnsupportedIpv4Literal(address) {
    const parts = address.split(".");
    if (parts.length === 0 || parts.length > 4) {
        return false;
    }
    if (parts.some((part) => part.length === 0)) {
        return true;
    }
    // Tighten only "ipv4-ish" literals (numbers + optional 0x prefix). Hostnames like
    // "example.com" must stay in hostname policy handling and not be treated as malformed IPs.
    return parts.every((part) => /^[0-9]+$/.test(part) || /^0x/i.test(part));
}
// Returns true for private/internal and special-use non-global addresses.
function isPrivateIpAddress(address, policy) {
    const normalized = (0, hostname_js_1.normalizeHostname)(address);
    if (!normalized) {
        return false;
    }
    const blockOptions = resolveIpv4SpecialUseBlockOptions(policy);
    const strictIp = (0, ip_js_1.parseCanonicalIpAddress)(normalized);
    if (strictIp) {
        if ((0, ip_js_1.isIpv4Address)(strictIp)) {
            return (0, ip_js_1.isBlockedSpecialUseIpv4Address)(strictIp, blockOptions);
        }
        if ((0, ip_js_1.isBlockedSpecialUseIpv6Address)(strictIp)) {
            return true;
        }
        const embeddedIpv4 = (0, ip_js_1.extractEmbeddedIpv4FromIpv6)(strictIp);
        if (embeddedIpv4) {
            return (0, ip_js_1.isBlockedSpecialUseIpv4Address)(embeddedIpv4, blockOptions);
        }
        return false;
    }
    // Security-critical parse failures should fail closed for any malformed IPv6 literal.
    if (normalized.includes(":") && !(0, ip_js_1.parseLooseIpAddress)(normalized)) {
        return true;
    }
    if (!(0, ip_js_1.isCanonicalDottedDecimalIPv4)(normalized) && (0, ip_js_1.isLegacyIpv4Literal)(normalized)) {
        return true;
    }
    if (looksLikeUnsupportedIpv4Literal(normalized)) {
        return true;
    }
    return false;
}
function isBlockedHostname(hostname) {
    const normalized = (0, hostname_js_1.normalizeHostname)(hostname);
    if (!normalized) {
        return false;
    }
    return isBlockedHostnameNormalized(normalized);
}
function isBlockedHostnameNormalized(normalized) {
    if (BLOCKED_HOSTNAMES.has(normalized)) {
        return true;
    }
    return (normalized.endsWith(".localhost") ||
        normalized.endsWith(".local") ||
        normalized.endsWith(".internal"));
}
function isBlockedHostnameOrIp(hostname, policy) {
    const normalized = (0, hostname_js_1.normalizeHostname)(hostname);
    if (!normalized) {
        return false;
    }
    return isBlockedHostnameNormalized(normalized) || isPrivateIpAddress(normalized, policy);
}
const BLOCKED_HOST_OR_IP_MESSAGE = "Blocked hostname or private/internal/special-use IP address";
const BLOCKED_RESOLVED_IP_MESSAGE = "Blocked: resolves to private/internal/special-use IP address";
function assertAllowedHostOrIpOrThrow(hostnameOrIp, policy) {
    if (isBlockedHostnameOrIp(hostnameOrIp, policy)) {
        throw new SsrFBlockedError(BLOCKED_HOST_OR_IP_MESSAGE);
    }
}
function resolveHostnamePolicyChecks(hostname, policy) {
    const normalized = (0, hostname_js_1.normalizeHostname)(hostname);
    if (!normalized) {
        throw new Error("Invalid hostname");
    }
    const hostnameAllowlist = normalizeHostnameAllowlist(policy?.hostnameAllowlist);
    const skipPrivateNetworkChecks = shouldSkipPrivateNetworkChecks(normalized, policy);
    if (!matchesHostnameAllowlist(normalized, hostnameAllowlist)) {
        throw new SsrFBlockedError(`Blocked hostname (not in allowlist): ${hostname}`);
    }
    if (!skipPrivateNetworkChecks) {
        // Fail fast for literal hosts/IPs before any DNS lookup side-effects.
        assertAllowedHostOrIpOrThrow(normalized, policy);
    }
    return { normalized, skipPrivateNetworkChecks };
}
function assertAllowedResolvedAddressesOrThrow(results, policy) {
    for (const entry of results) {
        // Reuse the exact same host/IP classifier as the pre-DNS check to avoid drift.
        if (isBlockedHostnameOrIp(entry.address, policy)) {
            throw new SsrFBlockedError(BLOCKED_RESOLVED_IP_MESSAGE);
        }
    }
}
function normalizeLookupResults(results) {
    if (Array.isArray(results)) {
        return results;
    }
    return [results];
}
function createPinnedLookup(params) {
    const normalizedHost = (0, hostname_js_1.normalizeHostname)(params.hostname);
    if (params.addresses.length === 0) {
        throw new Error(`Pinned lookup requires at least one address for ${params.hostname}`);
    }
    const fallback = params.fallback ?? node_dns_1.lookup;
    const fallbackLookup = fallback;
    const fallbackWithOptions = fallback;
    const records = params.addresses.map((address) => ({
        address,
        family: address.includes(":") ? 6 : 4,
    }));
    let index = 0;
    return ((host, options, callback) => {
        const cb = typeof options === "function" ? options : callback;
        if (!cb) {
            return;
        }
        const normalized = (0, hostname_js_1.normalizeHostname)(host);
        if (!normalized || normalized !== normalizedHost) {
            if (typeof options === "function" || options === undefined) {
                return fallbackLookup(host, cb);
            }
            return fallbackWithOptions(host, options, cb);
        }
        const opts = typeof options === "object" && options !== null
            ? options
            : {};
        const requestedFamily = typeof options === "number" ? options : typeof opts.family === "number" ? opts.family : 0;
        const candidates = requestedFamily === 4 || requestedFamily === 6
            ? records.filter((entry) => entry.family === requestedFamily)
            : records;
        const usable = candidates.length > 0 ? candidates : records;
        if (opts.all) {
            cb(null, usable);
            return;
        }
        const chosen = usable[index % usable.length];
        index += 1;
        cb(null, chosen.address, chosen.family);
    });
}
function dedupeAndPreferIpv4(results) {
    const seen = new Set();
    const ipv4 = [];
    const otherFamilies = [];
    for (const entry of results) {
        if (seen.has(entry.address)) {
            continue;
        }
        seen.add(entry.address);
        if (entry.family === 4) {
            ipv4.push(entry.address);
            continue;
        }
        otherFamilies.push(entry.address);
    }
    return [...ipv4, ...otherFamilies];
}
async function resolvePinnedHostnameWithPolicy(hostname, params = {}) {
    const { normalized, skipPrivateNetworkChecks } = resolveHostnamePolicyChecks(hostname, params.policy);
    const lookupFn = params.lookupFn ?? promises_1.lookup;
    const results = normalizeLookupResults((await lookupFn(normalized, { all: true })));
    if (results.length === 0) {
        throw new Error(`Unable to resolve hostname: ${hostname}`);
    }
    if (!skipPrivateNetworkChecks) {
        // Phase 2: re-check DNS answers so public hostnames cannot pivot to private targets.
        assertAllowedResolvedAddressesOrThrow(results, params.policy);
    }
    // Prefer addresses returned as IPv4 by DNS family metadata before other
    // families so Happy Eyeballs and pinned round-robin both attempt IPv4 first.
    const addresses = dedupeAndPreferIpv4(results);
    if (addresses.length === 0) {
        throw new Error(`Unable to resolve hostname: ${hostname}`);
    }
    return {
        hostname: normalized,
        addresses,
        lookup: createPinnedLookup({ hostname: normalized, addresses }),
    };
}
function assertHostnameAllowedWithPolicy(hostname, policy) {
    return resolveHostnamePolicyChecks(hostname, policy).normalized;
}
async function resolvePinnedHostname(hostname, lookupFn = promises_1.lookup) {
    return await resolvePinnedHostnameWithPolicy(hostname, { lookupFn });
}
function withPinnedLookup(lookup, connect) {
    return connect ? { ...connect, lookup } : { lookup };
}
function resolvePinnedDispatcherLookup(pinned, override, policy) {
    if (!override) {
        return pinned.lookup;
    }
    const normalizedOverrideHost = (0, hostname_js_1.normalizeHostname)(override.hostname);
    if (!normalizedOverrideHost || normalizedOverrideHost !== pinned.hostname) {
        throw new Error(`Pinned dispatcher override hostname mismatch: expected ${pinned.hostname}, got ${override.hostname}`);
    }
    const records = override.addresses.map((address) => ({
        address,
        family: address.includes(":") ? 6 : 4,
    }));
    if (!shouldSkipPrivateNetworkChecks(pinned.hostname, policy)) {
        assertAllowedResolvedAddressesOrThrow(records, policy);
    }
    return createPinnedLookup({
        hostname: pinned.hostname,
        addresses: [...override.addresses],
        fallback: pinned.lookup,
    });
}
function createPinnedDispatcher(pinned, policy, ssrfPolicy) {
    const lookup = resolvePinnedDispatcherLookup(pinned, policy?.pinnedHostname, ssrfPolicy);
    if (!policy || policy.mode === "direct") {
        return (0, undici_runtime_js_1.createHttp1Agent)({
            connect: withPinnedLookup(lookup, policy?.connect),
        });
    }
    if (policy.mode === "env-proxy") {
        return (0, undici_runtime_js_1.createHttp1EnvHttpProxyAgent)({
            connect: withPinnedLookup(lookup, policy.connect),
            ...(policy.proxyTls ? { proxyTls: { ...policy.proxyTls } } : {}),
        });
    }
    const proxyUrl = policy.proxyUrl.trim();
    const requestTls = withPinnedLookup(lookup, policy.proxyTls);
    if (!requestTls) {
        return (0, undici_runtime_js_1.createHttp1ProxyAgent)({ uri: proxyUrl });
    }
    return (0, undici_runtime_js_1.createHttp1ProxyAgent)({
        uri: proxyUrl,
        // `PinnedDispatcherPolicy.proxyTls` historically carried target-hop
        // transport hints for explicit proxies. Translate that to undici's
        // `requestTls` so HTTPS proxy tunnels keep the pinned DNS lookup.
        requestTls,
    });
}
async function closeDispatcher(dispatcher) {
    if (!dispatcher) {
        return;
    }
    const candidate = dispatcher;
    try {
        if (typeof candidate.close === "function") {
            await candidate.close();
            return;
        }
        if (typeof candidate.destroy === "function") {
            candidate.destroy();
        }
    }
    catch {
        // ignore dispatcher cleanup errors
    }
}
async function assertPublicHostname(hostname, lookupFn = promises_1.lookup) {
    await resolvePinnedHostname(hostname, lookupFn);
}
