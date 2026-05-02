"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildSystemPromptParams = buildSystemPromptParams;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
const git_root_js_1 = require("../infra/git-root.js");
const home_dir_js_1 = require("../infra/home-dir.js");
const date_time_js_1 = require("./date-time.js");
function buildSystemPromptParams(params) {
    const repoRoot = resolveRepoRoot({
        config: params.config,
        workspaceDir: params.workspaceDir,
        cwd: params.cwd,
    });
    const userTimezone = (0, date_time_js_1.resolveUserTimezone)(params.config?.agents?.defaults?.userTimezone);
    const userTimeFormat = (0, date_time_js_1.resolveUserTimeFormat)(params.config?.agents?.defaults?.timeFormat);
    const userTime = (0, date_time_js_1.formatUserTime)(new Date(), userTimezone, userTimeFormat);
    const stateDir = (0, paths_js_1.resolveStateDir)(process.env);
    const canvasRootDir = resolveCanvasRootDir({
        config: params.config,
        stateDir,
    });
    return {
        runtimeInfo: {
            agentId: params.agentId,
            ...params.runtime,
            repoRoot,
            canvasRootDir,
        },
        userTimezone,
        userTime,
        userTimeFormat,
    };
}
function resolveCanvasRootDir(params) {
    const configured = params.config?.canvasHost?.root?.trim();
    if (configured) {
        return node_path_1.default.resolve((0, home_dir_js_1.resolveHomeRelativePath)(configured, {
            env: process.env,
        }));
    }
    return node_path_1.default.resolve(node_path_1.default.join(params.stateDir, "canvas"));
}
function resolveRepoRoot(params) {
    const configured = params.config?.agents?.defaults?.repoRoot?.trim();
    if (configured) {
        try {
            const resolved = node_path_1.default.resolve(configured);
            const stat = node_fs_1.default.statSync(resolved);
            if (stat.isDirectory()) {
                return resolved;
            }
        }
        catch {
            // ignore invalid config path
        }
    }
    const candidates = [params.workspaceDir, params.cwd]
        .map((value) => value?.trim())
        .filter(Boolean);
    const seen = new Set();
    for (const candidate of candidates) {
        const resolved = node_path_1.default.resolve(candidate);
        if (seen.has(resolved)) {
            continue;
        }
        seen.add(resolved);
        const root = (0, git_root_js_1.findGitRoot)(resolved);
        if (root) {
            return root;
        }
    }
    return undefined;
}
