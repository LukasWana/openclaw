"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CONFIG_BACKUP_COUNT = void 0;
exports.rotateConfigBackups = rotateConfigBackups;
exports.hardenBackupPermissions = hardenBackupPermissions;
exports.cleanOrphanBackups = cleanOrphanBackups;
exports.maintainConfigBackups = maintainConfigBackups;
const node_path_1 = __importDefault(require("node:path"));
exports.CONFIG_BACKUP_COUNT = 5;
async function rotateConfigBackups(configPath, ioFs) {
    if (exports.CONFIG_BACKUP_COUNT <= 1) {
        return;
    }
    const backupBase = `${configPath}.bak`;
    const maxIndex = exports.CONFIG_BACKUP_COUNT - 1;
    await ioFs.unlink(`${backupBase}.${maxIndex}`).catch(() => {
        // best-effort
    });
    for (let index = maxIndex - 1; index >= 1; index -= 1) {
        await ioFs.rename(`${backupBase}.${index}`, `${backupBase}.${index + 1}`).catch(() => {
            // best-effort
        });
    }
    await ioFs.rename(backupBase, `${backupBase}.1`).catch(() => {
        // best-effort
    });
}
/**
 * Harden file permissions on all .bak files in the rotation ring.
 * copyFile does not guarantee permission preservation on all platforms
 * (e.g. Windows, some NFS mounts), so we explicitly chmod each backup
 * to owner-only (0o600) to match the main config file.
 */
async function hardenBackupPermissions(configPath, ioFs) {
    if (!ioFs.chmod) {
        return;
    }
    const backupBase = `${configPath}.bak`;
    // Harden the primary .bak
    await ioFs.chmod(backupBase, 0o600).catch(() => {
        // best-effort
    });
    // Harden numbered backups
    for (let i = 1; i < exports.CONFIG_BACKUP_COUNT; i++) {
        await ioFs.chmod(`${backupBase}.${i}`, 0o600).catch(() => {
            // best-effort
        });
    }
}
/**
 * Remove orphan .bak files that fall outside the managed rotation ring.
 * These can accumulate from interrupted writes, manual copies, or PID-stamped
 * backups (e.g. openclaw.json.bak.1772352289, openclaw.json.bak.before-marketing).
 *
 * Only files matching `<configBasename>.bak.*` are considered; the primary
 * `.bak` and numbered `.bak.1` through `.bak.{N-1}` are preserved.
 */
async function cleanOrphanBackups(configPath, ioFs) {
    if (!ioFs.readdir) {
        return;
    }
    const dir = node_path_1.default.dirname(configPath);
    const base = node_path_1.default.basename(configPath);
    const bakPrefix = `${base}.bak.`;
    // Build the set of valid numbered suffixes: "1", "2", ..., "{N-1}"
    const validSuffixes = new Set();
    for (let i = 1; i < exports.CONFIG_BACKUP_COUNT; i++) {
        validSuffixes.add(String(i));
    }
    let entries;
    try {
        entries = await ioFs.readdir(dir);
    }
    catch {
        return; // best-effort
    }
    for (const entry of entries) {
        if (!entry.startsWith(bakPrefix)) {
            continue;
        }
        const suffix = entry.slice(bakPrefix.length);
        if (validSuffixes.has(suffix)) {
            continue;
        }
        // This is an orphan — remove it
        await ioFs.unlink(node_path_1.default.join(dir, entry)).catch(() => {
            // best-effort
        });
    }
}
/**
 * Run the full backup maintenance cycle around config writes.
 * Order matters: rotate ring -> create new .bak -> harden modes -> prune orphan .bak.* files.
 */
async function maintainConfigBackups(configPath, ioFs) {
    await rotateConfigBackups(configPath, ioFs);
    await ioFs.copyFile(configPath, `${configPath}.bak`).catch(() => {
        // best-effort
    });
    await hardenBackupPermissions(configPath, ioFs);
    await cleanOrphanBackups(configPath, ioFs);
}
