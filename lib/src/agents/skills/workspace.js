"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatSkillsCompact = formatSkillsCompact;
exports.buildWorkspaceSkillSnapshot = buildWorkspaceSkillSnapshot;
exports.buildWorkspaceSkillsPrompt = buildWorkspaceSkillsPrompt;
exports.resolveSkillsPromptForRun = resolveSkillsPromptForRun;
exports.loadWorkspaceSkillEntries = loadWorkspaceSkillEntries;
exports.loadVisibleWorkspaceSkillEntries = loadVisibleWorkspaceSkillEntries;
exports.syncSkillsToWorkspace = syncSkillsToWorkspace;
exports.filterWorkspaceSkillEntries = filterWorkspaceSkillEntries;
exports.filterWorkspaceSkillEntriesWithOptions = filterWorkspaceSkillEntriesWithOptions;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const home_dir_js_1 = require("../../infra/home-dir.js");
const path_guards_js_1 = require("../../infra/path-guards.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const sandbox_paths_js_1 = require("../sandbox-paths.js");
const agent_filter_js_1 = require("./agent-filter.js");
const bundled_dir_js_1 = require("./bundled-dir.js");
const config_js_1 = require("./config.js");
const filter_js_1 = require("./filter.js");
const frontmatter_js_1 = require("./frontmatter.js");
const local_loader_js_1 = require("./local-loader.js");
const plugin_skills_js_1 = require("./plugin-skills.js");
const serialize_js_1 = require("./serialize.js");
const skill_contract_js_1 = require("./skill-contract.js");
const fsp = node_fs_1.default.promises;
const skillsLogger = (0, subsystem_js_1.createSubsystemLogger)("skills");
/**
 * Replace the user's home directory prefix with `~` in skill file paths
 * to reduce system prompt token usage. Models understand `~` expansion,
 * and the read tool resolves `~` to the home directory.
 *
 * Example: `/Users/alice/.bun/.../skills/github/SKILL.md`
 *       → `~/.bun/.../skills/github/SKILL.md`
 *
 * Saves ~5–6 tokens per skill path × N skills ≈ 400–600 tokens total.
 */
function resolveUserHomeDir() {
    return (0, home_dir_js_1.resolveOsHomeDir)(process.env, node_os_1.default.homedir);
}
function resolveNativeUserHomeDir() {
    try {
        return node_path_1.default.resolve(node_os_1.default.homedir());
    }
    catch {
        return undefined;
    }
}
function resolveCompactHomePrefixes() {
    const homes = [(0, utils_js_1.resolveHomeDir)(), resolveUserHomeDir(), resolveNativeUserHomeDir()].filter((home) => !!home);
    const resolvedHomes = homes.map((home) => node_path_1.default.resolve(home));
    const realHomes = resolvedHomes
        .map((home) => tryRealpath(home))
        .filter((home) => !!home);
    return [...resolvedHomes, ...realHomes]
        .filter((home, index, all) => all.indexOf(home) === index)
        .sort((a, b) => b.length - a.length);
}
function compactSkillPaths(skills) {
    const homes = resolveCompactHomePrefixes();
    if (homes.length === 0)
        return skills;
    return skills.map((s) => ({
        ...s,
        filePath: compactHomePath(s.filePath, homes),
    }));
}
function compactHomePath(filePath, homes) {
    for (const home of homes) {
        const prefix = home.endsWith(node_path_1.default.sep) ? home : home + node_path_1.default.sep;
        if (filePath.startsWith(prefix)) {
            return "~/" + filePath.slice(prefix.length);
        }
    }
    return filePath;
}
function compactPathForConsoleMessage(filePath) {
    return compactHomePath(filePath, resolveCompactHomePrefixes());
}
function isSkillVisibleInAvailableSkillsPrompt(entry) {
    if (entry.exposure) {
        return entry.exposure.includeInAvailableSkillsPrompt !== false;
    }
    if (entry.invocation) {
        return entry.invocation.disableModelInvocation !== true;
    }
    return entry.skill.disableModelInvocation !== true;
}
function filterSkillEntries(entries, config, skillFilter, eligibility) {
    let filtered = entries.filter((entry) => (0, config_js_1.shouldIncludeSkill)({ entry, config, eligibility }));
    // If skillFilter is provided, only include skills in the filter list.
    if (skillFilter !== undefined) {
        const normalized = (0, filter_js_1.normalizeSkillFilter)(skillFilter) ?? [];
        const label = normalized.length > 0 ? normalized.join(", ") : "(none)";
        skillsLogger.debug(`Applying skill filter: ${label}`);
        filtered =
            normalized.length > 0
                ? filtered.filter((entry) => normalized.includes(entry.skill.name))
                : [];
        skillsLogger.debug(`After skill filter: ${filtered.map((entry) => entry.skill.name).join(", ") || "(none)"}`);
    }
    return filtered;
}
const DEFAULT_MAX_CANDIDATES_PER_ROOT = 300;
const DEFAULT_MAX_SKILLS_LOADED_PER_SOURCE = 200;
const DEFAULT_MAX_SKILLS_IN_PROMPT = 150;
const DEFAULT_MAX_SKILLS_PROMPT_CHARS = 18000;
const DEFAULT_MAX_SKILL_FILE_BYTES = 256000;
function resolveSkillsLimits(config, agentId) {
    const limits = config?.skills?.limits;
    const agentSkillsLimits = (0, agent_filter_js_1.resolveEffectiveAgentSkillsLimits)(config, agentId);
    return {
        maxCandidatesPerRoot: limits?.maxCandidatesPerRoot ?? DEFAULT_MAX_CANDIDATES_PER_ROOT,
        maxSkillsLoadedPerSource: limits?.maxSkillsLoadedPerSource ?? DEFAULT_MAX_SKILLS_LOADED_PER_SOURCE,
        maxSkillsInPrompt: limits?.maxSkillsInPrompt ?? DEFAULT_MAX_SKILLS_IN_PROMPT,
        maxSkillsPromptChars: agentSkillsLimits?.maxSkillsPromptChars ??
            limits?.maxSkillsPromptChars ??
            DEFAULT_MAX_SKILLS_PROMPT_CHARS,
        maxSkillFileBytes: limits?.maxSkillFileBytes ?? DEFAULT_MAX_SKILL_FILE_BYTES,
    };
}
function listChildDirectories(dir) {
    try {
        const entries = node_fs_1.default.readdirSync(dir, { withFileTypes: true });
        const dirs = [];
        for (const entry of entries) {
            if (entry.name.startsWith("."))
                continue;
            if (entry.name === "node_modules")
                continue;
            const fullPath = node_path_1.default.join(dir, entry.name);
            if (entry.isDirectory()) {
                dirs.push(entry.name);
                continue;
            }
            if (entry.isSymbolicLink()) {
                try {
                    if (node_fs_1.default.statSync(fullPath).isDirectory()) {
                        dirs.push(entry.name);
                    }
                }
                catch {
                    // ignore broken symlinks
                }
            }
        }
        return dirs;
    }
    catch {
        return [];
    }
}
function tryRealpath(filePath) {
    try {
        return node_fs_1.default.realpathSync(filePath);
    }
    catch {
        return null;
    }
}
function isSymlinkPath(filePath) {
    try {
        return node_fs_1.default.lstatSync(filePath).isSymbolicLink();
    }
    catch {
        return false;
    }
}
function buildEscapedSkillPathReason(params) {
    const candidateIsSymlink = isSymlinkPath(params.candidatePath);
    if (params.source === "openclaw-bundled" && candidateIsSymlink) {
        return {
            reason: "bundled-symlink-escape",
            consoleHint: "reason=bundled-symlink-escape hint=likely-stray-local-symlink-or-checkout-mutation",
        };
    }
    if (candidateIsSymlink) {
        return {
            reason: "symlink-escape",
            consoleHint: "reason=symlink-escape",
        };
    }
    if (params.source === "openclaw-bundled") {
        return {
            reason: "bundled-root-escape",
            consoleHint: "reason=bundled-root-escape hint=likely-stray-local-symlink-or-checkout-mutation",
        };
    }
    return {
        reason: "path-escape",
        consoleHint: "reason=path-escape",
    };
}
function warnEscapedSkillPath(params) {
    const compactRootDir = compactPathForConsoleMessage(params.rootDir);
    const compactRootRealPath = compactPathForConsoleMessage(params.rootRealPath);
    const compactCandidatePath = compactPathForConsoleMessage(params.candidatePath);
    const compactCandidateRealPath = compactPathForConsoleMessage(params.candidateRealPath);
    const rootResolved = node_path_1.default.resolve(params.rootDir) === params.rootRealPath
        ? ""
        : ` rootResolved=${compactRootRealPath}`;
    const escapeReason = buildEscapedSkillPathReason({
        source: params.source,
        candidatePath: params.candidatePath,
    });
    skillsLogger.warn("Skipping escaped skill path outside its configured root.", {
        source: params.source,
        rootDir: params.rootDir,
        rootRealPath: params.rootRealPath,
        path: params.candidatePath,
        realPath: params.candidateRealPath,
        reason: escapeReason.reason,
        consoleMessage: `Skipping escaped skill path outside its configured root: ` +
            `source=${params.source} root=${compactRootDir}${rootResolved} ` +
            `${escapeReason.consoleHint} requested=${compactCandidatePath} ` +
            `resolved=${compactCandidateRealPath}`,
    });
}
function resolveContainedSkillPath(params) {
    const candidateRealPath = tryRealpath(params.candidatePath);
    if (!candidateRealPath) {
        return null;
    }
    if ((0, path_guards_js_1.isPathInside)(params.rootRealPath, candidateRealPath)) {
        return candidateRealPath;
    }
    warnEscapedSkillPath({
        source: params.source,
        rootDir: params.rootDir,
        rootRealPath: params.rootRealPath,
        candidatePath: node_path_1.default.resolve(params.candidatePath),
        candidateRealPath,
    });
    return null;
}
function filterLoadedSkillsInsideRoot(params) {
    return params.skills.filter((skill) => {
        const baseDirRealPath = resolveContainedSkillPath({
            source: params.source,
            rootDir: params.rootDir,
            rootRealPath: params.rootRealPath,
            candidatePath: skill.baseDir,
        });
        if (!baseDirRealPath) {
            return false;
        }
        const skillFileRealPath = resolveContainedSkillPath({
            source: params.source,
            rootDir: params.rootDir,
            rootRealPath: params.rootRealPath,
            candidatePath: skill.filePath,
        });
        return Boolean(skillFileRealPath);
    });
}
function resolveNestedSkillsRoot(dir, opts) {
    const nested = node_path_1.default.join(dir, "skills");
    try {
        if (!node_fs_1.default.existsSync(nested) || !node_fs_1.default.statSync(nested).isDirectory()) {
            return { baseDir: dir };
        }
    }
    catch {
        return { baseDir: dir };
    }
    // Heuristic: if `dir/skills/*/SKILL.md` exists for any entry, treat `dir/skills` as the real root.
    // Note: don't stop at 25, but keep a cap to avoid pathological scans.
    const nestedDirs = listChildDirectories(nested);
    const scanLimit = Math.max(0, opts?.maxEntriesToScan ?? 100);
    const toScan = scanLimit === 0 ? [] : nestedDirs.slice(0, Math.min(nestedDirs.length, scanLimit));
    for (const name of toScan) {
        const skillMd = node_path_1.default.join(nested, name, "SKILL.md");
        if (node_fs_1.default.existsSync(skillMd)) {
            return { baseDir: nested, note: `Detected nested skills root at ${nested}` };
        }
    }
    return { baseDir: dir };
}
function unwrapLoadedSkills(loaded) {
    if (Array.isArray(loaded)) {
        return loaded;
    }
    if (loaded && typeof loaded === "object" && "skills" in loaded) {
        const skills = loaded.skills;
        if (Array.isArray(skills)) {
            return skills;
        }
    }
    return [];
}
function loadSkillEntries(workspaceDir, opts) {
    const limits = resolveSkillsLimits(opts?.config, opts?.agentId);
    const loadSkills = (params) => {
        const rootDir = node_path_1.default.resolve(params.dir);
        const rootRealPath = tryRealpath(rootDir) ?? rootDir;
        const resolved = resolveNestedSkillsRoot(params.dir, {
            maxEntriesToScan: limits.maxCandidatesPerRoot,
        });
        const baseDir = resolved.baseDir;
        const baseDirRealPath = resolveContainedSkillPath({
            source: params.source,
            rootDir,
            rootRealPath,
            candidatePath: baseDir,
        });
        if (!baseDirRealPath) {
            return [];
        }
        // If the root itself is a skill directory, just load it directly (but enforce size cap).
        const rootSkillMd = node_path_1.default.join(baseDir, "SKILL.md");
        if (node_fs_1.default.existsSync(rootSkillMd)) {
            const rootSkillRealPath = resolveContainedSkillPath({
                source: params.source,
                rootDir,
                rootRealPath: baseDirRealPath,
                candidatePath: rootSkillMd,
            });
            if (!rootSkillRealPath) {
                return [];
            }
            try {
                const size = node_fs_1.default.statSync(rootSkillRealPath).size;
                if (size > limits.maxSkillFileBytes) {
                    skillsLogger.warn("Skipping skills root due to oversized SKILL.md.", {
                        dir: baseDir,
                        filePath: rootSkillMd,
                        size,
                        maxSkillFileBytes: limits.maxSkillFileBytes,
                    });
                    return [];
                }
            }
            catch {
                return [];
            }
            const loaded = (0, local_loader_js_1.loadSkillsFromDirSafe)({
                dir: baseDir,
                source: params.source,
                maxBytes: limits.maxSkillFileBytes,
            });
            return filterLoadedSkillsInsideRoot({
                skills: unwrapLoadedSkills(loaded),
                source: params.source,
                rootDir,
                rootRealPath: baseDirRealPath,
            });
        }
        const childDirs = listChildDirectories(baseDir);
        const suspicious = childDirs.length > limits.maxCandidatesPerRoot;
        const maxCandidates = Math.max(0, limits.maxSkillsLoadedPerSource);
        const limitedChildren = childDirs.slice().sort().slice(0, maxCandidates);
        if (suspicious) {
            skillsLogger.warn("Skills root looks suspiciously large, truncating discovery.", {
                dir: params.dir,
                baseDir,
                childDirCount: childDirs.length,
                maxCandidatesPerRoot: limits.maxCandidatesPerRoot,
                maxSkillsLoadedPerSource: limits.maxSkillsLoadedPerSource,
            });
        }
        else if (childDirs.length > maxCandidates) {
            skillsLogger.warn("Skills root has many entries, truncating discovery.", {
                dir: params.dir,
                baseDir,
                childDirCount: childDirs.length,
                maxSkillsLoadedPerSource: limits.maxSkillsLoadedPerSource,
            });
        }
        const loadedSkills = [];
        // Only consider immediate subfolders that look like skills (have SKILL.md) and are under size cap.
        for (const name of limitedChildren) {
            const skillDir = node_path_1.default.join(baseDir, name);
            const skillDirRealPath = resolveContainedSkillPath({
                source: params.source,
                rootDir,
                rootRealPath: baseDirRealPath,
                candidatePath: skillDir,
            });
            if (!skillDirRealPath) {
                continue;
            }
            const skillMd = node_path_1.default.join(skillDir, "SKILL.md");
            if (!node_fs_1.default.existsSync(skillMd)) {
                continue;
            }
            const skillMdRealPath = resolveContainedSkillPath({
                source: params.source,
                rootDir,
                rootRealPath: baseDirRealPath,
                candidatePath: skillMd,
            });
            if (!skillMdRealPath) {
                continue;
            }
            try {
                const size = node_fs_1.default.statSync(skillMdRealPath).size;
                if (size > limits.maxSkillFileBytes) {
                    skillsLogger.warn("Skipping skill due to oversized SKILL.md.", {
                        skill: name,
                        filePath: skillMd,
                        size,
                        maxSkillFileBytes: limits.maxSkillFileBytes,
                    });
                    continue;
                }
            }
            catch {
                continue;
            }
            const loaded = (0, local_loader_js_1.loadSkillsFromDirSafe)({
                dir: skillDir,
                source: params.source,
                maxBytes: limits.maxSkillFileBytes,
            });
            loadedSkills.push(...filterLoadedSkillsInsideRoot({
                skills: unwrapLoadedSkills(loaded),
                source: params.source,
                rootDir,
                rootRealPath: baseDirRealPath,
            }));
            if (loadedSkills.length >= limits.maxSkillsLoadedPerSource) {
                break;
            }
        }
        if (loadedSkills.length > limits.maxSkillsLoadedPerSource) {
            return loadedSkills
                .slice()
                .sort((a, b) => a.name.localeCompare(b.name, "en"))
                .slice(0, limits.maxSkillsLoadedPerSource);
        }
        return loadedSkills;
    };
    const managedSkillsDir = opts?.managedSkillsDir ?? node_path_1.default.join(utils_js_1.CONFIG_DIR, "skills");
    const workspaceSkillsDir = node_path_1.default.resolve(workspaceDir, "skills");
    const bundledSkillsDir = opts?.bundledSkillsDir ?? (0, bundled_dir_js_1.resolveBundledSkillsDir)();
    const extraDirsRaw = opts?.config?.skills?.load?.extraDirs ?? [];
    const extraDirs = extraDirsRaw.map((d) => (0, string_coerce_js_1.normalizeOptionalString)(d) ?? "").filter(Boolean);
    const pluginSkillDirs = (0, plugin_skills_js_1.resolvePluginSkillDirs)({
        workspaceDir,
        config: opts?.config,
    });
    const mergedExtraDirs = [...extraDirs, ...pluginSkillDirs];
    const bundledSkills = bundledSkillsDir
        ? loadSkills({
            dir: bundledSkillsDir,
            source: "openclaw-bundled",
        })
        : [];
    const extraSkills = mergedExtraDirs.flatMap((dir) => {
        const resolved = (0, utils_js_1.resolveUserPath)(dir);
        return loadSkills({
            dir: resolved,
            source: "openclaw-extra",
        });
    });
    const managedSkills = loadSkills({
        dir: managedSkillsDir,
        source: "openclaw-managed",
    });
    const osHomeDir = resolveUserHomeDir();
    const personalAgentsSkillsDir = osHomeDir
        ? node_path_1.default.resolve(osHomeDir, ".agents", "skills")
        : node_path_1.default.resolve(".agents", "skills");
    const personalAgentsSkills = loadSkills({
        dir: personalAgentsSkillsDir,
        source: "agents-skills-personal",
    });
    const projectAgentsSkillsDir = node_path_1.default.resolve(workspaceDir, ".agents", "skills");
    const projectAgentsSkills = loadSkills({
        dir: projectAgentsSkillsDir,
        source: "agents-skills-project",
    });
    const workspaceSkills = loadSkills({
        dir: workspaceSkillsDir,
        source: "openclaw-workspace",
    });
    const merged = new Map();
    // Precedence: extra < bundled < managed < agents-skills-personal < agents-skills-project < workspace
    for (const skill of extraSkills) {
        merged.set(skill.name, skill);
    }
    for (const skill of bundledSkills) {
        merged.set(skill.name, skill);
    }
    for (const skill of managedSkills) {
        merged.set(skill.name, skill);
    }
    for (const skill of personalAgentsSkills) {
        merged.set(skill.name, skill);
    }
    for (const skill of projectAgentsSkills) {
        merged.set(skill.name, skill);
    }
    for (const skill of workspaceSkills) {
        merged.set(skill.name, skill);
    }
    const skillEntries = Array.from(merged.values())
        .sort((a, b) => a.name.localeCompare(b.name, "en"))
        .map((skill) => {
        const frontmatter = (0, local_loader_js_1.readSkillFrontmatterSafe)({
            rootDir: skill.baseDir,
            filePath: skill.filePath,
            maxBytes: limits.maxSkillFileBytes,
        }) ?? {};
        const invocation = (0, frontmatter_js_1.resolveSkillInvocationPolicy)(frontmatter);
        return {
            skill,
            frontmatter,
            metadata: (0, frontmatter_js_1.resolveOpenClawMetadata)(frontmatter),
            invocation,
            exposure: {
                includeInRuntimeRegistry: true,
                // Freshly loaded entries preserve the documented disable-model-invocation
                // contract, while legacy entries without exposure metadata still use the
                // fallback in isSkillVisibleInAvailableSkillsPrompt().
                includeInAvailableSkillsPrompt: invocation.disableModelInvocation !== true,
                userInvocable: invocation.userInvocable !== false,
            },
        };
    });
    return skillEntries;
}
function escapeXml(str) {
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}
/**
 * Compact skill catalog: name + location only (no description).
 * Used as a fallback when the full format exceeds the char budget,
 * preserving awareness of all skills before resorting to dropping.
 */
function formatSkillsCompact(skills) {
    if (skills.length === 0)
        return "";
    const lines = [
        "\n\nThe following skills provide specialized instructions for specific tasks.",
        "Use the read tool to load a skill's file when the task matches its name.",
        "When a skill file references a relative path, resolve it against the skill directory (parent of SKILL.md / dirname of the path) and use that absolute path in tool commands.",
        "",
        "<available_skills>",
    ];
    for (const skill of skills) {
        lines.push("  <skill>");
        lines.push(`    <name>${escapeXml(skill.name)}</name>`);
        lines.push(`    <location>${escapeXml(skill.filePath)}</location>`);
        lines.push("  </skill>");
    }
    lines.push("</available_skills>");
    return lines.join("\n");
}
// Budget reserved for the compact-mode warning line prepended by the caller.
const COMPACT_WARNING_OVERHEAD = 150;
function applySkillsPromptLimits(params) {
    const limits = resolveSkillsLimits(params.config, params.agentId);
    const total = params.skills.length;
    const byCount = params.skills.slice(0, Math.max(0, limits.maxSkillsInPrompt));
    let skillsForPrompt = byCount;
    let truncated = total > byCount.length;
    let compact = false;
    const fitsFull = (skills) => (0, skill_contract_js_1.formatSkillsForPrompt)(skills).length <= limits.maxSkillsPromptChars;
    // Reserve space for the warning line the caller prepends in compact mode.
    const compactBudget = limits.maxSkillsPromptChars - COMPACT_WARNING_OVERHEAD;
    const fitsCompact = (skills) => formatSkillsCompact(skills).length <= compactBudget;
    if (!fitsFull(skillsForPrompt)) {
        // Full format exceeds budget. Try compact (name + location, no description)
        // to preserve awareness of all skills before dropping any.
        if (fitsCompact(skillsForPrompt)) {
            compact = true;
            // No skills dropped — only format downgraded. Preserve existing truncated state.
        }
        else {
            // Compact still too large — binary search the largest prefix that fits.
            compact = true;
            let lo = 0;
            let hi = skillsForPrompt.length;
            while (lo < hi) {
                const mid = Math.ceil((lo + hi) / 2);
                if (fitsCompact(skillsForPrompt.slice(0, mid))) {
                    lo = mid;
                }
                else {
                    hi = mid - 1;
                }
            }
            skillsForPrompt = skillsForPrompt.slice(0, lo);
            truncated = true;
        }
    }
    return { skillsForPrompt, truncated, compact };
}
function buildWorkspaceSkillSnapshot(workspaceDir, opts) {
    const { eligible, prompt, resolvedSkills } = resolveWorkspaceSkillPromptState(workspaceDir, opts);
    const skillFilter = resolveEffectiveWorkspaceSkillFilter(opts);
    return {
        prompt,
        skills: eligible.map((entry) => ({
            name: entry.skill.name,
            primaryEnv: entry.metadata?.primaryEnv,
            requiredEnv: entry.metadata?.requires?.env?.slice(),
        })),
        ...(skillFilter === undefined ? {} : { skillFilter }),
        resolvedSkills,
        version: opts?.snapshotVersion,
    };
}
function buildWorkspaceSkillsPrompt(workspaceDir, opts) {
    return resolveWorkspaceSkillPromptState(workspaceDir, opts).prompt;
}
function resolveEffectiveWorkspaceSkillFilter(opts) {
    if (opts?.skillFilter !== undefined) {
        return (0, filter_js_1.normalizeSkillFilter)(opts.skillFilter);
    }
    if (!opts?.config || !opts.agentId) {
        return undefined;
    }
    return (0, agent_filter_js_1.resolveEffectiveAgentSkillFilter)(opts.config, opts.agentId);
}
function resolveWorkspaceSkillPromptState(workspaceDir, opts) {
    const skillEntries = opts?.entries ?? loadSkillEntries(workspaceDir, opts);
    const effectiveSkillFilter = resolveEffectiveWorkspaceSkillFilter(opts);
    const eligible = filterSkillEntries(skillEntries, opts?.config, effectiveSkillFilter, opts?.eligibility);
    const promptEntries = eligible.filter((entry) => isSkillVisibleInAvailableSkillsPrompt(entry));
    const remoteNote = opts?.eligibility?.remote?.note?.trim();
    const resolvedSkills = promptEntries.map((entry) => entry.skill);
    // Derive prompt-facing skills with compacted paths (e.g. ~/...) once.
    // Budget checks and final render both use this same representation so the
    // tier decision is based on the exact strings that end up in the prompt.
    // resolvedSkills keeps canonical paths for snapshot / runtime consumers.
    const promptSkills = compactSkillPaths(resolvedSkills)
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, "en"));
    const { skillsForPrompt, truncated, compact } = applySkillsPromptLimits({
        skills: promptSkills,
        config: opts?.config,
        agentId: opts?.agentId,
    });
    const truncationNote = truncated
        ? `⚠️ Skills truncated: included ${skillsForPrompt.length} of ${resolvedSkills.length}${compact ? " (compact format, descriptions omitted)" : ""}. Run \`openclaw skills check\` to audit.`
        : compact
            ? `⚠️ Skills catalog using compact format (descriptions omitted). Run \`openclaw skills check\` to audit.`
            : "";
    const prompt = [
        remoteNote,
        truncationNote,
        compact ? formatSkillsCompact(skillsForPrompt) : (0, skill_contract_js_1.formatSkillsForPrompt)(skillsForPrompt),
    ]
        .filter(Boolean)
        .join("\n");
    return { eligible, prompt, resolvedSkills };
}
function resolveSkillsPromptForRun(params) {
    const snapshotPrompt = params.skillsSnapshot?.prompt?.trim();
    if (snapshotPrompt) {
        return snapshotPrompt;
    }
    if (params.entries && params.entries.length > 0) {
        const prompt = buildWorkspaceSkillsPrompt(params.workspaceDir, {
            entries: params.entries,
            config: params.config,
            agentId: params.agentId,
        });
        return prompt.trim() ? prompt : "";
    }
    return "";
}
function loadWorkspaceSkillEntries(workspaceDir, opts) {
    const entries = loadSkillEntries(workspaceDir, opts);
    const effectiveSkillFilter = resolveEffectiveWorkspaceSkillFilter(opts);
    if (effectiveSkillFilter === undefined) {
        return entries;
    }
    return filterSkillEntries(entries, opts?.config, effectiveSkillFilter, opts?.eligibility);
}
function loadVisibleWorkspaceSkillEntries(workspaceDir, opts) {
    const entries = loadSkillEntries(workspaceDir, opts);
    const effectiveSkillFilter = resolveEffectiveWorkspaceSkillFilter(opts);
    return filterSkillEntries(entries, opts?.config, effectiveSkillFilter, opts?.eligibility);
}
function resolveUniqueSyncedSkillDirName(base, used) {
    if (!used.has(base)) {
        used.add(base);
        return base;
    }
    for (let index = 2; index < 10000; index += 1) {
        const candidate = `${base}-${index}`;
        if (!used.has(candidate)) {
            used.add(candidate);
            return candidate;
        }
    }
    let fallbackIndex = 10000;
    let fallback = `${base}-${fallbackIndex}`;
    while (used.has(fallback)) {
        fallbackIndex += 1;
        fallback = `${base}-${fallbackIndex}`;
    }
    used.add(fallback);
    return fallback;
}
function resolveSyncedSkillDestinationPath(params) {
    const sourceDirName = node_path_1.default.basename(params.entry.skill.baseDir).trim();
    if (!sourceDirName || sourceDirName === "." || sourceDirName === "..") {
        return null;
    }
    const uniqueDirName = resolveUniqueSyncedSkillDirName(sourceDirName, params.usedDirNames);
    return (0, sandbox_paths_js_1.resolveSandboxPath)({
        filePath: uniqueDirName,
        cwd: params.targetSkillsDir,
        root: params.targetSkillsDir,
    }).resolved;
}
async function syncSkillsToWorkspace(params) {
    const sourceDir = (0, utils_js_1.resolveUserPath)(params.sourceWorkspaceDir);
    const targetDir = (0, utils_js_1.resolveUserPath)(params.targetWorkspaceDir);
    if (sourceDir === targetDir) {
        return;
    }
    await (0, serialize_js_1.serializeByKey)(`syncSkills:${targetDir}`, async () => {
        const targetSkillsDir = node_path_1.default.join(targetDir, "skills");
        const entries = loadWorkspaceSkillEntries(sourceDir, {
            config: params.config,
            skillFilter: params.skillFilter,
            agentId: params.agentId,
            eligibility: params.eligibility,
            managedSkillsDir: params.managedSkillsDir,
            bundledSkillsDir: params.bundledSkillsDir,
        });
        await fsp.rm(targetSkillsDir, { recursive: true, force: true });
        await fsp.mkdir(targetSkillsDir, { recursive: true });
        const usedDirNames = new Set();
        for (const entry of entries) {
            let dest = null;
            try {
                dest = resolveSyncedSkillDestinationPath({
                    targetSkillsDir,
                    entry,
                    usedDirNames,
                });
            }
            catch (error) {
                const message = error instanceof Error ? error.message : JSON.stringify(error);
                skillsLogger.warn(`Failed to resolve safe destination for ${entry.skill.name}: ${message}`);
                continue;
            }
            if (!dest) {
                skillsLogger.warn(`Failed to resolve safe destination for ${entry.skill.name}: invalid source directory name`);
                continue;
            }
            try {
                await fsp.cp(entry.skill.baseDir, dest, {
                    recursive: true,
                    force: true,
                    filter: (src) => {
                        const name = node_path_1.default.basename(src);
                        return !(name === ".git" || name === "node_modules");
                    },
                });
            }
            catch (error) {
                const message = error instanceof Error ? error.message : JSON.stringify(error);
                skillsLogger.warn(`Failed to copy ${entry.skill.name} to sandbox: ${message}`);
            }
        }
    });
}
function filterWorkspaceSkillEntries(entries, config) {
    return filterSkillEntries(entries, config);
}
function filterWorkspaceSkillEntriesWithOptions(entries, opts) {
    return filterSkillEntries(entries, opts?.config, opts?.skillFilter, opts?.eligibility);
}
