"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.noteSessionLockHealth = noteSessionLockHealth;
const session_dirs_js_1 = require("../agents/session-dirs.js");
const session_write_lock_js_1 = require("../agents/session-write-lock.js");
const paths_js_1 = require("../config/paths.js");
const note_js_1 = require("../terminal/note.js");
const utils_js_1 = require("../utils.js");
const DEFAULT_STALE_MS = 30 * 60 * 1000;
function formatAge(ageMs) {
    if (ageMs === null) {
        return "unknown";
    }
    const seconds = Math.floor(ageMs / 1000);
    if (seconds < 60) {
        return `${seconds}s`;
    }
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    if (minutes < 60) {
        return `${minutes}m${remainingSeconds}s`;
    }
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return `${hours}h${remainingMinutes}m`;
}
function formatLockLine(lock) {
    const pidStatus = lock.pid === null ? "pid=missing" : `pid=${lock.pid} (${lock.pidAlive ? "alive" : "dead"})`;
    const ageStatus = `age=${formatAge(lock.ageMs)}`;
    const staleStatus = lock.stale
        ? `stale=yes (${lock.staleReasons.join(", ") || "unknown"})`
        : "stale=no";
    const removedStatus = lock.removed ? " [removed]" : "";
    return `- ${(0, utils_js_1.shortenHomePath)(lock.lockPath)} ${pidStatus} ${ageStatus} ${staleStatus}${removedStatus}`;
}
async function noteSessionLockHealth(params) {
    const shouldRepair = params?.shouldRepair === true;
    const staleMs = params?.staleMs ?? DEFAULT_STALE_MS;
    let sessionDirs = [];
    try {
        sessionDirs = await (0, session_dirs_js_1.resolveAgentSessionDirs)((0, paths_js_1.resolveStateDir)(process.env));
    }
    catch (err) {
        (0, note_js_1.note)(`- Failed to inspect session lock files: ${String(err)}`, "Session locks");
        return;
    }
    if (sessionDirs.length === 0) {
        return;
    }
    const allLocks = [];
    for (const sessionsDir of sessionDirs) {
        const result = await (0, session_write_lock_js_1.cleanStaleLockFiles)({
            sessionsDir,
            staleMs,
            removeStale: shouldRepair,
        });
        allLocks.push(...result.locks);
    }
    if (allLocks.length === 0) {
        return;
    }
    const staleCount = allLocks.filter((lock) => lock.stale).length;
    const removedCount = allLocks.filter((lock) => lock.removed).length;
    const lines = [
        `- Found ${allLocks.length} session lock file${allLocks.length === 1 ? "" : "s"}.`,
        ...allLocks.toSorted((a, b) => a.lockPath.localeCompare(b.lockPath)).map(formatLockLine),
    ];
    if (staleCount > 0 && !shouldRepair) {
        lines.push(`- ${staleCount} lock file${staleCount === 1 ? " is" : "s are"} stale.`);
        lines.push('- Run "openclaw doctor --fix" to remove stale lock files automatically.');
    }
    if (shouldRepair && removedCount > 0) {
        lines.push(`- Removed ${removedCount} stale session lock file${removedCount === 1 ? "" : "s"}.`);
    }
    (0, note_js_1.note)(lines.join("\n"), "Session locks");
}
