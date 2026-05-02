"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadSkillsFromDirSafe = loadSkillsFromDirSafe;
exports.readSkillFrontmatterSafe = readSkillFrontmatterSafe;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const safe_open_sync_js_1 = require("../../infra/safe-open-sync.js");
const frontmatter_js_1 = require("./frontmatter.js");
const skill_contract_js_1 = require("./skill-contract.js");
function isPathWithinRoot(rootRealPath, candidatePath) {
    const relative = node_path_1.default.relative(rootRealPath, candidatePath);
    return (relative === "" ||
        (!relative.startsWith(`..${node_path_1.default.sep}`) && relative !== ".." && !node_path_1.default.isAbsolute(relative)));
}
function readSkillFileSync(params) {
    const opened = (0, safe_open_sync_js_1.openVerifiedFileSync)({
        filePath: params.filePath,
        rejectPathSymlink: true,
        maxBytes: params.maxBytes,
    });
    if (!opened.ok) {
        return null;
    }
    try {
        if (!isPathWithinRoot(params.rootRealPath, opened.path)) {
            return null;
        }
        return node_fs_1.default.readFileSync(opened.fd, "utf8");
    }
    finally {
        node_fs_1.default.closeSync(opened.fd);
    }
}
function loadSingleSkillDirectory(params) {
    const skillFilePath = node_path_1.default.join(params.skillDir, "SKILL.md");
    const raw = readSkillFileSync({
        rootRealPath: params.rootRealPath,
        filePath: skillFilePath,
        maxBytes: params.maxBytes,
    });
    if (!raw) {
        return null;
    }
    let frontmatter;
    try {
        frontmatter = (0, frontmatter_js_1.parseFrontmatter)(raw);
    }
    catch {
        return null;
    }
    const fallbackName = node_path_1.default.basename(params.skillDir).trim();
    const name = frontmatter.name?.trim() || fallbackName;
    const description = frontmatter.description?.trim();
    if (!name || !description) {
        return null;
    }
    const invocation = (0, frontmatter_js_1.resolveSkillInvocationPolicy)(frontmatter);
    const filePath = node_path_1.default.resolve(skillFilePath);
    const baseDir = node_path_1.default.resolve(params.skillDir);
    return {
        name,
        description,
        filePath,
        baseDir,
        source: params.source,
        sourceInfo: (0, skill_contract_js_1.createSyntheticSourceInfo)(filePath, {
            source: params.source,
            baseDir,
            scope: "project",
            origin: "top-level",
        }),
        disableModelInvocation: invocation.disableModelInvocation,
    };
}
function listCandidateSkillDirs(dir) {
    try {
        return node_fs_1.default
            .readdirSync(dir, { withFileTypes: true })
            .filter((entry) => entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== "node_modules")
            .map((entry) => node_path_1.default.join(dir, entry.name))
            .sort((left, right) => left.localeCompare(right));
    }
    catch {
        return [];
    }
}
function loadSkillsFromDirSafe(params) {
    const rootDir = node_path_1.default.resolve(params.dir);
    let rootRealPath;
    try {
        rootRealPath = node_fs_1.default.realpathSync(rootDir);
    }
    catch {
        return { skills: [] };
    }
    const rootSkill = loadSingleSkillDirectory({
        skillDir: rootDir,
        source: params.source,
        rootRealPath,
        maxBytes: params.maxBytes,
    });
    if (rootSkill) {
        return { skills: [rootSkill] };
    }
    const skills = listCandidateSkillDirs(rootDir)
        .map((skillDir) => loadSingleSkillDirectory({
        skillDir,
        source: params.source,
        rootRealPath,
        maxBytes: params.maxBytes,
    }))
        .filter((skill) => skill !== null);
    return { skills };
}
function readSkillFrontmatterSafe(params) {
    let rootRealPath;
    try {
        rootRealPath = node_fs_1.default.realpathSync(node_path_1.default.resolve(params.rootDir));
    }
    catch {
        return null;
    }
    const raw = readSkillFileSync({
        rootRealPath,
        filePath: node_path_1.default.resolve(params.filePath),
        maxBytes: params.maxBytes,
    });
    if (!raw) {
        return null;
    }
    try {
        return (0, frontmatter_js_1.parseFrontmatter)(raw);
    }
    catch {
        return null;
    }
}
