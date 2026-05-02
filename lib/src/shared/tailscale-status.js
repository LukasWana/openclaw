"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveTailnetHostWithRunner = resolveTailnetHostWithRunner;
const zod_1 = require("zod");
const zod_parse_js_1 = require("../utils/zod-parse.js");
const TAILSCALE_STATUS_COMMAND_CANDIDATES = [
    "tailscale",
    "/Applications/Tailscale.app/Contents/MacOS/Tailscale",
];
const TailscaleStatusSchema = zod_1.z.object({
    Self: zod_1.z
        .object({
        DNSName: zod_1.z.string().optional(),
        TailscaleIPs: zod_1.z.array(zod_1.z.string()).optional(),
    })
        .optional(),
});
function parsePossiblyNoisyStatus(raw) {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start === -1 || end <= start) {
        return null;
    }
    return (0, zod_parse_js_1.safeParseJsonWithSchema)(TailscaleStatusSchema, raw.slice(start, end + 1));
}
function extractTailnetHostFromStatusJson(raw) {
    const parsed = parsePossiblyNoisyStatus(raw);
    const dns = parsed?.Self?.DNSName;
    if (dns && dns.length > 0) {
        return dns.replace(/\.$/, "");
    }
    const ips = parsed?.Self?.TailscaleIPs ?? [];
    return ips.length > 0 ? (ips[0] ?? null) : null;
}
async function resolveTailnetHostWithRunner(runCommandWithTimeout) {
    if (!runCommandWithTimeout) {
        return null;
    }
    for (const candidate of TAILSCALE_STATUS_COMMAND_CANDIDATES) {
        try {
            const result = await runCommandWithTimeout([candidate, "status", "--json"], {
                timeoutMs: 5000,
            });
            if (result.code !== 0) {
                continue;
            }
            const raw = result.stdout.trim();
            if (!raw) {
                continue;
            }
            const host = extractTailnetHostFromStatusJson(raw);
            if (host) {
                return host;
            }
        }
        catch {
            continue;
        }
    }
    return null;
}
