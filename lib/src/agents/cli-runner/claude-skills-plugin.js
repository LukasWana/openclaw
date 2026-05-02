"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.prepareClaudeCliSkillsPlugin = prepareClaudeCliSkillsPlugin;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const tmp_openclaw_dir_js_1 = require("../../infra/tmp-openclaw-dir.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const log_js_1 = require("./log.js");
const CLAUDE_CLI_BACKEND_ID = "claude-cli";
const OPENCLAW_CLAUDE_PLUGIN_NAME = "openclaw-skills";
function sanitizeSkillDirName(name, used) {
    const base = name
        .trim()
        .replace(/[^A-Za-z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80) || "skill";
    const safeBase = base.startsWith(".") ? `skill-${base.replace(/^\.+/, "") || "skill"}` : base;
    let candidate = safeBase;
    for (let index = 2; used.has(candidate); index += 1) {
        candidate = `${safeBase}-${index}`;
    }
    used.add(candidate);
    return candidate;
}
async function collectClaudePluginSkills(snapshot) {
    const skills = snapshot?.resolvedSkills ?? [];
    if (skills.length === 0) {
        return [];
    }
    const usedTargetNames = new Set();
    const materialized = [];
    for (const skill of skills) {
        const name = skill.name?.trim();
        const skillFilePath = skill.filePath?.trim();
        if (!name || !skillFilePath) {
            continue;
        }
        try {
            await promises_1.default.access(skillFilePath);
        }
        catch {
            log_js_1.cliBackendLog.warn(`claude skill plugin skipped missing skill file: ${skillFilePath}`);
            continue;
        }
        materialized.push({
            name,
            sourceDir: node_path_1.default.dirname(skillFilePath),
            targetDirName: sanitizeSkillDirName(name, usedTargetNames),
        });
    }
    return materialized;
}
async function linkOrCopySkillDir(params) {
    try {
        await promises_1.default.symlink(params.sourceDir, params.targetDir, process.platform === "win32" ? "junction" : "dir");
    }
    catch {
        await promises_1.default.cp(params.sourceDir, params.targetDir, {
            recursive: true,
            force: true,
            verbatimSymlinks: true,
        });
    }
}
async function prepareClaudeCliSkillsPlugin(params) {
    if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.backendId) !== CLAUDE_CLI_BACKEND_ID) {
        return { args: [], cleanup: async () => { } };
    }
    const skills = await collectClaudePluginSkills(params.skillsSnapshot);
    if (skills.length === 0) {
        return { args: [], cleanup: async () => { } };
    }
    const tempDir = await promises_1.default.mkdtemp(node_path_1.default.join((0, tmp_openclaw_dir_js_1.resolvePreferredOpenClawTmpDir)(), "openclaw-claude-skills-"));
    const pluginDir = node_path_1.default.join(tempDir, OPENCLAW_CLAUDE_PLUGIN_NAME);
    const manifestDir = node_path_1.default.join(pluginDir, ".claude-plugin");
    const skillsDir = node_path_1.default.join(pluginDir, "skills");
    await promises_1.default.mkdir(manifestDir, { recursive: true, mode: 0o700 });
    await promises_1.default.mkdir(skillsDir, { recursive: true, mode: 0o700 });
    const manifest = {
        name: OPENCLAW_CLAUDE_PLUGIN_NAME,
        version: "0.0.0",
        description: "Session-scoped OpenClaw skills selected for this agent run.",
        skills: "./skills",
    };
    await promises_1.default.writeFile(node_path_1.default.join(manifestDir, "plugin.json"), `${JSON.stringify(manifest, null, 2)}\n`, {
        encoding: "utf-8",
        mode: 0o600,
    });
    let linkedSkillCount = 0;
    for (const skill of skills) {
        try {
            await linkOrCopySkillDir({
                sourceDir: skill.sourceDir,
                targetDir: node_path_1.default.join(skillsDir, skill.targetDirName),
            });
            linkedSkillCount += 1;
        }
        catch (error) {
            log_js_1.cliBackendLog.warn(`claude skill plugin skipped ${skill.name}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    if (linkedSkillCount === 0) {
        await promises_1.default.rm(tempDir, { recursive: true, force: true });
        return { args: [], cleanup: async () => { } };
    }
    return {
        args: ["--plugin-dir", pluginDir],
        pluginDir,
        cleanup: async () => {
            await promises_1.default.rm(tempDir, { recursive: true, force: true });
        },
    };
}
