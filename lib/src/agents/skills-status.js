"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildWorkspaceSkillStatus = buildWorkspaceSkillStatus;
const node_path_1 = __importDefault(require("node:path"));
const entry_status_js_1 = require("../shared/entry-status.js");
const utils_js_1 = require("../utils.js");
const skills_js_1 = require("./skills.js");
const bundled_context_js_1 = require("./skills/bundled-context.js");
const source_js_1 = require("./skills/source.js");
function resolveSkillKey(entry) {
    return entry.metadata?.skillKey ?? entry.skill.name;
}
function selectPreferredInstallSpec(install, prefs) {
    if (install.length === 0) {
        return undefined;
    }
    const indexed = install.map((spec, index) => ({ spec, index }));
    const findKind = (kind) => indexed.find((item) => item.spec.kind === kind);
    const brewSpec = findKind("brew");
    const nodeSpec = findKind("node");
    const goSpec = findKind("go");
    const uvSpec = findKind("uv");
    const downloadSpec = findKind("download");
    const brewAvailable = (0, skills_js_1.hasBinary)("brew");
    // Table-driven preference chain; first match wins.
    const pickers = [
        () => (prefs.preferBrew && brewAvailable ? brewSpec : undefined),
        () => uvSpec,
        () => nodeSpec,
        // Only prefer brew when available to avoid guaranteed failure on Linux/Docker.
        () => (brewAvailable ? brewSpec : undefined),
        () => goSpec,
        // Prefer download over an unavailable brew spec.
        () => downloadSpec,
        // Last resort: surface descriptive brew-missing error instead of "no installer found".
        () => brewSpec,
        () => indexed[0],
    ];
    for (const pick of pickers) {
        const selected = pick();
        if (selected) {
            return selected;
        }
    }
    return undefined;
}
function normalizeInstallOptions(entry, prefs) {
    // If the skill is explicitly OS-scoped, don't surface install actions on unsupported platforms.
    // (Installers run locally; remote OS eligibility is handled separately.)
    const requiredOs = entry.metadata?.os ?? [];
    if (requiredOs.length > 0 && !requiredOs.includes(process.platform)) {
        return [];
    }
    const install = entry.metadata?.install ?? [];
    if (install.length === 0) {
        return [];
    }
    const platform = process.platform;
    const filtered = install.filter((spec) => {
        const osList = spec.os ?? [];
        return osList.length === 0 || osList.includes(platform);
    });
    if (filtered.length === 0) {
        return [];
    }
    const toOption = (spec, index) => {
        const id = (spec.id ?? `${spec.kind}-${index}`).trim();
        const bins = spec.bins ?? [];
        let label = (spec.label ?? "").trim();
        if (spec.kind === "node" && spec.package) {
            label = `Install ${spec.package} (${prefs.nodeManager})`;
        }
        if (!label) {
            if (spec.kind === "brew" && spec.formula) {
                label = `Install ${spec.formula} (brew)`;
            }
            else if (spec.kind === "node" && spec.package) {
                label = `Install ${spec.package} (${prefs.nodeManager})`;
            }
            else if (spec.kind === "go" && spec.module) {
                label = `Install ${spec.module} (go)`;
            }
            else if (spec.kind === "uv" && spec.package) {
                label = `Install ${spec.package} (uv)`;
            }
            else if (spec.kind === "download" && spec.url) {
                const url = spec.url.trim();
                const last = url.split("/").pop();
                label = `Download ${last && last.length > 0 ? last : url}`;
            }
            else {
                label = "Run installer";
            }
        }
        return { id, kind: spec.kind, label, bins };
    };
    const allDownloads = filtered.every((spec) => spec.kind === "download");
    if (allDownloads) {
        return filtered.map((spec, index) => toOption(spec, index));
    }
    const preferred = selectPreferredInstallSpec(filtered, prefs);
    if (!preferred) {
        return [];
    }
    return [toOption(preferred.spec, preferred.index)];
}
function buildSkillStatus(entry, config, prefs, eligibility, bundledNames) {
    const skillKey = resolveSkillKey(entry);
    const skillConfig = (0, skills_js_1.resolveSkillConfig)(config, skillKey);
    const disabled = skillConfig?.enabled === false;
    const allowBundled = (0, skills_js_1.resolveBundledAllowlist)(config);
    const blockedByAllowlist = !(0, skills_js_1.isBundledSkillAllowed)(entry, allowBundled);
    const always = entry.metadata?.always === true;
    const isEnvSatisfied = (envName) => Boolean(process.env[envName] ||
        skillConfig?.env?.[envName] ||
        (skillConfig?.apiKey && entry.metadata?.primaryEnv === envName));
    const isConfigSatisfied = (pathStr) => (0, skills_js_1.isConfigPathTruthy)(config, pathStr);
    const skillSource = (0, source_js_1.resolveSkillSource)(entry.skill);
    const bundled = skillSource === "openclaw-bundled" ||
        (skillSource === "unknown" && bundledNames?.has(entry.skill.name) === true);
    const { emoji, homepage, required, missing, requirementsSatisfied, configChecks } = (0, entry_status_js_1.evaluateEntryRequirementsForCurrentPlatform)({
        always,
        entry,
        hasLocalBin: skills_js_1.hasBinary,
        remote: eligibility?.remote,
        isEnvSatisfied,
        isConfigSatisfied,
    });
    const eligible = !disabled && !blockedByAllowlist && requirementsSatisfied;
    return {
        name: entry.skill.name,
        description: entry.skill.description,
        source: skillSource,
        bundled,
        filePath: entry.skill.filePath,
        baseDir: entry.skill.baseDir,
        skillKey,
        primaryEnv: entry.metadata?.primaryEnv,
        emoji,
        homepage,
        always,
        disabled,
        blockedByAllowlist,
        eligible,
        requirements: required,
        missing,
        configChecks,
        install: normalizeInstallOptions(entry, prefs ?? (0, skills_js_1.resolveSkillsInstallPreferences)(config)),
    };
}
function buildWorkspaceSkillStatus(workspaceDir, opts) {
    const managedSkillsDir = opts?.managedSkillsDir ?? node_path_1.default.join(utils_js_1.CONFIG_DIR, "skills");
    const bundledContext = (0, bundled_context_js_1.resolveBundledSkillsContext)();
    const skillEntries = opts?.entries ??
        (0, skills_js_1.loadWorkspaceSkillEntries)(workspaceDir, {
            config: opts?.config,
            managedSkillsDir,
            bundledSkillsDir: bundledContext.dir,
        });
    const prefs = (0, skills_js_1.resolveSkillsInstallPreferences)(opts?.config);
    return {
        workspaceDir,
        managedSkillsDir,
        skills: skillEntries.map((entry) => buildSkillStatus(entry, opts?.config, prefs, opts?.eligibility, bundledContext.names)),
    };
}
