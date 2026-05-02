"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readClawHubSkillsLockfile = readClawHubSkillsLockfile;
exports.writeClawHubSkillsLockfile = writeClawHubSkillsLockfile;
exports.readClawHubSkillOrigin = readClawHubSkillOrigin;
exports.writeClawHubSkillOrigin = writeClawHubSkillOrigin;
exports.searchSkillsFromClawHub = searchSkillsFromClawHub;
exports.installSkillFromClawHub = installSkillFromClawHub;
exports.updateSkillsFromClawHub = updateSkillsFromClawHub;
exports.readTrackedClawHubSkillSlugs = readTrackedClawHubSkillSlugs;
exports.computeSkillFingerprint = computeSkillFingerprint;
const node_crypto_1 = require("node:crypto");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const archive_js_1 = require("../infra/archive.js");
const clawhub_js_1 = require("../infra/clawhub.js");
const errors_js_1 = require("../infra/errors.js");
const install_flow_js_1 = require("../infra/install-flow.js");
const install_package_dir_js_1 = require("../infra/install-package-dir.js");
const install_safe_path_js_1 = require("../infra/install-safe-path.js");
const DOT_DIR = ".clawhub";
const LEGACY_DOT_DIR = ".clawdhub";
const SKILL_ORIGIN_RELATIVE_PATH = node_path_1.default.join(DOT_DIR, "origin.json");
const VALID_SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;
// eslint-disable-next-line no-control-regex -- detects any character outside printable ASCII
const NON_ASCII_PATTERN = /[^\x00-\x7F]/;
function normalizeTrackedSlug(raw) {
    const slug = raw.trim();
    if (!slug || slug.includes("/") || slug.includes("\\") || slug.includes("..")) {
        throw new Error(`Invalid skill slug: ${raw}`);
    }
    return slug;
}
function validateRequestedSlug(raw) {
    const slug = normalizeTrackedSlug(raw);
    if (NON_ASCII_PATTERN.test(slug) || !VALID_SLUG_PATTERN.test(slug)) {
        throw new Error(`Invalid skill slug: ${raw}`);
    }
    return slug;
}
async function resolveRequestedUpdateSlug(params) {
    const trackedSlug = normalizeTrackedSlug(params.requestedSlug);
    const trackedTargetDir = resolveSkillInstallDir(params.workspaceDir, trackedSlug);
    const trackedOrigin = await readClawHubSkillOrigin(trackedTargetDir);
    if (trackedOrigin || params.lock.skills[trackedSlug]) {
        return trackedSlug;
    }
    return validateRequestedSlug(params.requestedSlug);
}
function resolveSkillInstallDir(workspaceDir, slug) {
    const skillsDir = node_path_1.default.join(node_path_1.default.resolve(workspaceDir), "skills");
    const target = (0, install_safe_path_js_1.resolveSafeInstallDir)({
        baseDir: skillsDir,
        id: slug,
        invalidNameMessage: "invalid skill target path",
    });
    if (!target.ok) {
        throw new Error(target.error);
    }
    return target.path;
}
async function ensureSkillRoot(rootDir) {
    for (const candidate of ["SKILL.md", "skill.md", "skills.md", "SKILL.MD"]) {
        if (await (0, archive_js_1.fileExists)(node_path_1.default.join(rootDir, candidate))) {
            return;
        }
    }
    throw new Error("downloaded archive is missing SKILL.md");
}
async function readClawHubSkillsLockfile(workspaceDir) {
    const candidates = [
        node_path_1.default.join(workspaceDir, DOT_DIR, "lock.json"),
        node_path_1.default.join(workspaceDir, LEGACY_DOT_DIR, "lock.json"),
    ];
    for (const candidate of candidates) {
        try {
            const raw = JSON.parse(await promises_1.default.readFile(candidate, "utf8"));
            if (raw.version === 1 && raw.skills && typeof raw.skills === "object") {
                return {
                    version: 1,
                    skills: raw.skills,
                };
            }
        }
        catch {
            // ignore
        }
    }
    return { version: 1, skills: {} };
}
async function writeClawHubSkillsLockfile(workspaceDir, lockfile) {
    const targetPath = node_path_1.default.join(workspaceDir, DOT_DIR, "lock.json");
    await promises_1.default.mkdir(node_path_1.default.dirname(targetPath), { recursive: true });
    await promises_1.default.writeFile(targetPath, `${JSON.stringify(lockfile, null, 2)}\n`, "utf8");
}
async function readClawHubSkillOrigin(skillDir) {
    const candidates = [
        node_path_1.default.join(skillDir, DOT_DIR, "origin.json"),
        node_path_1.default.join(skillDir, LEGACY_DOT_DIR, "origin.json"),
    ];
    for (const candidate of candidates) {
        try {
            const raw = JSON.parse(await promises_1.default.readFile(candidate, "utf8"));
            if (raw.version === 1 &&
                typeof raw.registry === "string" &&
                typeof raw.slug === "string" &&
                typeof raw.installedVersion === "string" &&
                typeof raw.installedAt === "number") {
                return raw;
            }
        }
        catch {
            // ignore
        }
    }
    return null;
}
async function writeClawHubSkillOrigin(skillDir, origin) {
    const targetPath = node_path_1.default.join(skillDir, SKILL_ORIGIN_RELATIVE_PATH);
    await promises_1.default.mkdir(node_path_1.default.dirname(targetPath), { recursive: true });
    await promises_1.default.writeFile(targetPath, `${JSON.stringify(origin, null, 2)}\n`, "utf8");
}
async function searchSkillsFromClawHub(params) {
    return await (0, clawhub_js_1.searchClawHubSkills)({
        query: params.query?.trim() || "*",
        limit: params.limit,
        baseUrl: params.baseUrl,
    });
}
async function resolveInstallVersion(params) {
    const detail = await (0, clawhub_js_1.fetchClawHubSkillDetail)({
        slug: params.slug,
        baseUrl: params.baseUrl,
    });
    if (!detail.skill) {
        throw new Error(`Skill "${params.slug}" not found on ClawHub.`);
    }
    const resolvedVersion = params.version ?? detail.latestVersion?.version;
    if (!resolvedVersion) {
        throw new Error(`Skill "${params.slug}" has no installable version.`);
    }
    return {
        detail,
        version: resolvedVersion,
    };
}
async function installExtractedSkill(params) {
    await ensureSkillRoot(params.extractedRoot);
    const targetDir = resolveSkillInstallDir(params.workspaceDir, params.slug);
    const install = await (0, install_package_dir_js_1.installPackageDir)({
        sourceDir: params.extractedRoot,
        targetDir,
        mode: params.mode,
        timeoutMs: 120000,
        logger: params.logger,
        copyErrorPrefix: "failed to install skill",
        hasDeps: false,
        depsLogMessage: "",
    });
    if (!install.ok) {
        return install;
    }
    return { ok: true, targetDir };
}
async function performClawHubSkillInstall(params) {
    try {
        const { detail, version } = await resolveInstallVersion({
            slug: params.slug,
            version: params.version,
            baseUrl: params.baseUrl,
        });
        const targetDir = resolveSkillInstallDir(params.workspaceDir, params.slug);
        if (!params.force && (await (0, archive_js_1.fileExists)(targetDir))) {
            return {
                ok: false,
                error: `Skill already exists at ${targetDir}. Re-run with force/update.`,
            };
        }
        params.logger?.info?.(`Downloading ${params.slug}@${version} from ClawHub…`);
        const archive = await (0, clawhub_js_1.downloadClawHubSkillArchive)({
            slug: params.slug,
            version,
            baseUrl: params.baseUrl,
        });
        try {
            const install = await (0, install_flow_js_1.withExtractedArchiveRoot)({
                archivePath: archive.archivePath,
                tempDirPrefix: "openclaw-skill-clawhub-",
                timeoutMs: 120000,
                rootMarkers: ["SKILL.md"],
                onExtracted: async (rootDir) => await installExtractedSkill({
                    workspaceDir: params.workspaceDir,
                    slug: params.slug,
                    extractedRoot: rootDir,
                    mode: params.force ? "update" : "install",
                    logger: params.logger,
                }),
            });
            if (!install.ok) {
                return install;
            }
            const installedAt = Date.now();
            await writeClawHubSkillOrigin(install.targetDir, {
                version: 1,
                registry: (0, clawhub_js_1.resolveClawHubBaseUrl)(params.baseUrl),
                slug: params.slug,
                installedVersion: version,
                installedAt,
            });
            const lock = await readClawHubSkillsLockfile(params.workspaceDir);
            lock.skills[params.slug] = {
                version,
                installedAt,
            };
            await writeClawHubSkillsLockfile(params.workspaceDir, lock);
            return {
                ok: true,
                slug: params.slug,
                version,
                targetDir: install.targetDir,
                detail,
            };
        }
        finally {
            await archive.cleanup().catch(() => undefined);
        }
    }
    catch (err) {
        return {
            ok: false,
            error: (0, errors_js_1.formatErrorMessage)(err),
        };
    }
}
async function installRequestedSkillFromClawHub(params) {
    try {
        return await performClawHubSkillInstall({
            ...params,
            slug: validateRequestedSlug(params.slug),
        });
    }
    catch (err) {
        return {
            ok: false,
            error: (0, errors_js_1.formatErrorMessage)(err),
        };
    }
}
async function installTrackedSkillFromClawHub(params) {
    try {
        return await performClawHubSkillInstall({
            ...params,
            slug: normalizeTrackedSlug(params.slug),
        });
    }
    catch (err) {
        return {
            ok: false,
            error: (0, errors_js_1.formatErrorMessage)(err),
        };
    }
}
async function resolveTrackedUpdateTarget(params) {
    const targetDir = resolveSkillInstallDir(params.workspaceDir, params.slug);
    const origin = (await readClawHubSkillOrigin(targetDir)) ?? null;
    if (!origin && !params.lock.skills[params.slug]) {
        return {
            ok: false,
            slug: params.slug,
            error: `Skill "${params.slug}" is not tracked as a ClawHub install.`,
        };
    }
    return {
        ok: true,
        slug: params.slug,
        baseUrl: origin?.registry ?? params.baseUrl,
        previousVersion: origin?.installedVersion ?? params.lock.skills[params.slug]?.version ?? null,
    };
}
async function installSkillFromClawHub(params) {
    return await installRequestedSkillFromClawHub(params);
}
async function updateSkillsFromClawHub(params) {
    const lock = await readClawHubSkillsLockfile(params.workspaceDir);
    const slugs = params.slug
        ? [
            await resolveRequestedUpdateSlug({
                workspaceDir: params.workspaceDir,
                requestedSlug: params.slug,
                lock,
            }),
        ]
        : Object.keys(lock.skills).map((slug) => normalizeTrackedSlug(slug));
    const results = [];
    for (const slug of slugs) {
        const tracked = await resolveTrackedUpdateTarget({
            workspaceDir: params.workspaceDir,
            slug,
            lock,
            baseUrl: params.baseUrl,
        });
        if (!tracked.ok) {
            results.push({
                ok: false,
                error: tracked.error,
            });
            continue;
        }
        const install = await installTrackedSkillFromClawHub({
            workspaceDir: params.workspaceDir,
            slug: tracked.slug,
            baseUrl: tracked.baseUrl,
            force: true,
            logger: params.logger,
        });
        if (!install.ok) {
            results.push(install);
            continue;
        }
        results.push({
            ok: true,
            slug: tracked.slug,
            previousVersion: tracked.previousVersion,
            version: install.version,
            changed: tracked.previousVersion !== install.version,
            targetDir: install.targetDir,
        });
    }
    return results;
}
async function readTrackedClawHubSkillSlugs(workspaceDir) {
    const lock = await readClawHubSkillsLockfile(workspaceDir);
    return Object.keys(lock.skills).toSorted();
}
async function computeSkillFingerprint(skillDir) {
    const digest = (0, node_crypto_1.createHash)("sha256");
    const queue = [skillDir];
    while (queue.length > 0) {
        const current = queue.shift();
        if (!current) {
            continue;
        }
        const entries = await promises_1.default.readdir(current, { withFileTypes: true });
        entries.sort((left, right) => left.name.localeCompare(right.name));
        for (const entry of entries) {
            if (entry.name.startsWith(".")) {
                continue;
            }
            const fullPath = node_path_1.default.join(current, entry.name);
            if (entry.isDirectory()) {
                queue.push(fullPath);
                continue;
            }
            if (!entry.isFile()) {
                continue;
            }
            const relPath = node_path_1.default.relative(skillDir, fullPath).split(node_path_1.default.sep).join("/");
            digest.update(relPath);
            digest.update("\n");
            digest.update(await promises_1.default.readFile(fullPath));
            digest.update("\n");
        }
    }
    return digest.digest("hex");
}
