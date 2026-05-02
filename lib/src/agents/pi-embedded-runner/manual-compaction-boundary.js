"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hardenManualCompactionBoundary = hardenManualCompactionBoundary;
const promises_1 = __importDefault(require("node:fs/promises"));
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
function serializeSessionFile(header, entries) {
    return ([JSON.stringify(header), ...entries.map((entry) => JSON.stringify(entry))].join("\n") + "\n");
}
function replaceLatestCompactionBoundary(params) {
    return params.entries.map((entry) => {
        if (entry.type !== "compaction" || entry.id !== params.compactionEntryId) {
            return entry;
        }
        return {
            ...entry,
            // Manual /compact is an explicit checkpoint request, so make the
            // rebuilt context start from the summary itself instead of preserving
            // an upstream "recent tail" that can keep large prior turns alive.
            firstKeptEntryId: entry.id,
        };
    });
}
async function hardenManualCompactionBoundary(params) {
    const sessionManager = pi_coding_agent_1.SessionManager.open(params.sessionFile);
    if (typeof sessionManager.getHeader !== "function" ||
        typeof sessionManager.getLeafEntry !== "function" ||
        typeof sessionManager.buildSessionContext !== "function" ||
        typeof sessionManager.getEntries !== "function") {
        return {
            applied: false,
            messages: [],
        };
    }
    const header = sessionManager.getHeader();
    const leaf = sessionManager.getLeafEntry();
    if (!header || leaf?.type !== "compaction") {
        const sessionContext = sessionManager.buildSessionContext();
        return {
            applied: false,
            leafId: typeof sessionManager.getLeafId === "function"
                ? (sessionManager.getLeafId() ?? undefined)
                : undefined,
            messages: sessionContext.messages,
        };
    }
    if (leaf.firstKeptEntryId === leaf.id) {
        const sessionContext = sessionManager.buildSessionContext();
        return {
            applied: false,
            firstKeptEntryId: leaf.id,
            leafId: typeof sessionManager.getLeafId === "function"
                ? (sessionManager.getLeafId() ?? undefined)
                : undefined,
            messages: sessionContext.messages,
        };
    }
    const content = serializeSessionFile(header, replaceLatestCompactionBoundary({
        entries: sessionManager.getEntries(),
        compactionEntryId: leaf.id,
    }));
    const tmpFile = `${params.sessionFile}.manual-compaction-tmp`;
    await promises_1.default.writeFile(tmpFile, content, "utf-8");
    await promises_1.default.rename(tmpFile, params.sessionFile);
    const refreshed = pi_coding_agent_1.SessionManager.open(params.sessionFile);
    const sessionContext = refreshed.buildSessionContext();
    return {
        applied: true,
        firstKeptEntryId: leaf.id,
        leafId: refreshed.getLeafId() ?? undefined,
        messages: sessionContext.messages,
    };
}
