"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeWideAreaDomain = normalizeWideAreaDomain;
exports.resolveWideAreaDiscoveryDomain = resolveWideAreaDiscoveryDomain;
exports.getWideAreaZonePath = getWideAreaZonePath;
exports.renderWideAreaGatewayZoneText = renderWideAreaGatewayZoneText;
exports.writeWideAreaGatewayZone = writeWideAreaGatewayZone;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
function normalizeWideAreaDomain(raw) {
    const trimmed = raw?.trim();
    if (!trimmed) {
        return null;
    }
    return trimmed.endsWith(".") ? trimmed : `${trimmed}.`;
}
function resolveWideAreaDiscoveryDomain(params) {
    const env = params?.env ?? process.env;
    const candidate = params?.configDomain ?? env.OPENCLAW_WIDE_AREA_DOMAIN ?? null;
    return normalizeWideAreaDomain(candidate);
}
function zoneFilenameForDomain(domain) {
    return `${domain.replace(/\.$/, "")}.db`;
}
function getWideAreaZonePath(domain) {
    return node_path_1.default.join(utils_js_1.CONFIG_DIR, "dns", zoneFilenameForDomain(domain));
}
function dnsLabel(raw, fallback) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw)
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-+/, "")
        .replace(/-+$/, "");
    const out = normalized.length > 0 ? normalized : fallback;
    return out.length <= 63 ? out : out.slice(0, 63);
}
function txtQuote(value) {
    const escaped = value.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replaceAll("\n", "\\n");
    return `"${escaped}"`;
}
function formatYyyyMmDd(date) {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, "0");
    const d = String(date.getUTCDate()).padStart(2, "0");
    return `${y}${m}${d}`;
}
function nextSerial(existingSerial, now) {
    const today = formatYyyyMmDd(now);
    const base = Number.parseInt(`${today}01`, 10);
    if (!existingSerial || !Number.isFinite(existingSerial)) {
        return base;
    }
    const existing = String(existingSerial);
    if (existing.startsWith(today)) {
        return existingSerial + 1;
    }
    return base;
}
function extractSerial(zoneText) {
    const match = zoneText.match(/^\s*@\s+IN\s+SOA\s+\S+\s+\S+\s+(\d+)\s+/m);
    if (!match) {
        return null;
    }
    const parsed = Number.parseInt(match[1], 10);
    return Number.isFinite(parsed) ? parsed : null;
}
function extractContentHash(zoneText) {
    const match = zoneText.match(/^\s*;\s*openclaw-content-hash:\s*(\S+)\s*$/m);
    return match?.[1] ?? null;
}
function computeContentHash(body) {
    // Cheap stable hash; avoids importing crypto (and keeps deterministic across runtimes).
    let h = 2166136261;
    for (let i = 0; i < body.length; i++) {
        h ^= body.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
}
function renderZone(opts) {
    const hostname = node_os_1.default.hostname().split(".")[0] ?? "openclaw";
    const hostLabel = dnsLabel(opts.hostLabel ?? hostname, "openclaw");
    const instanceLabel = dnsLabel(opts.instanceLabel ?? `${hostname}-gateway`, "openclaw-gw");
    const domain = normalizeWideAreaDomain(opts.domain) ?? "local.";
    const txt = [
        `displayName=${opts.displayName.trim() || hostname}`,
        `role=gateway`,
        `transport=gateway`,
        `gatewayPort=${opts.gatewayPort}`,
    ];
    if (opts.gatewayTlsEnabled) {
        txt.push(`gatewayTls=1`);
        if (opts.gatewayTlsFingerprintSha256) {
            txt.push(`gatewayTlsSha256=${opts.gatewayTlsFingerprintSha256}`);
        }
    }
    if (opts.tailnetDns?.trim()) {
        txt.push(`tailnetDns=${opts.tailnetDns.trim()}`);
    }
    if (typeof opts.sshPort === "number" && opts.sshPort > 0) {
        txt.push(`sshPort=${opts.sshPort}`);
    }
    if (opts.cliPath?.trim()) {
        txt.push(`cliPath=${opts.cliPath.trim()}`);
    }
    const records = [];
    records.push(`$ORIGIN ${domain}`);
    records.push(`$TTL 60`);
    const soaLine = `@ IN SOA ns1 hostmaster ${opts.serial} 7200 3600 1209600 60`;
    records.push(soaLine);
    records.push(`@ IN NS ns1`);
    records.push(`ns1 IN A ${opts.tailnetIPv4}`);
    records.push(`${hostLabel} IN A ${opts.tailnetIPv4}`);
    if (opts.tailnetIPv6) {
        records.push(`${hostLabel} IN AAAA ${opts.tailnetIPv6}`);
    }
    records.push(`_openclaw-gw._tcp IN PTR ${instanceLabel}._openclaw-gw._tcp`);
    records.push(`${instanceLabel}._openclaw-gw._tcp IN SRV 0 0 ${opts.gatewayPort} ${hostLabel}`);
    records.push(`${instanceLabel}._openclaw-gw._tcp IN TXT ${txt.map(txtQuote).join(" ")}`);
    const contentBody = `${records.join("\n")}\n`;
    const hashBody = `${records
        .map((line) => line === soaLine ? `@ IN SOA ns1 hostmaster SERIAL 7200 3600 1209600 60` : line)
        .join("\n")}\n`;
    const contentHash = computeContentHash(hashBody);
    return `; openclaw-content-hash: ${contentHash}\n${contentBody}`;
}
function renderWideAreaGatewayZoneText(opts) {
    return renderZone(opts);
}
async function writeWideAreaGatewayZone(opts) {
    const domain = normalizeWideAreaDomain(opts.domain);
    if (!domain) {
        throw new Error("wide-area discovery domain is required");
    }
    const zonePath = getWideAreaZonePath(domain);
    await (0, utils_js_1.ensureDir)(node_path_1.default.dirname(zonePath));
    const existing = (() => {
        try {
            return node_fs_1.default.readFileSync(zonePath, "utf-8");
        }
        catch {
            return null;
        }
    })();
    const nextNoSerial = renderWideAreaGatewayZoneText({ ...opts, serial: 0 });
    const nextHash = extractContentHash(nextNoSerial);
    const existingHash = existing ? extractContentHash(existing) : null;
    if (existing && nextHash && existingHash === nextHash) {
        return { zonePath, changed: false };
    }
    const existingSerial = existing ? extractSerial(existing) : null;
    const serial = nextSerial(existingSerial, new Date());
    const next = renderWideAreaGatewayZoneText({ ...opts, serial });
    node_fs_1.default.writeFileSync(zonePath, next, "utf-8");
    return { zonePath, changed: true };
}
