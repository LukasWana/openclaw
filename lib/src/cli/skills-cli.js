"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatSkillsList = exports.formatSkillsCheck = exports.formatSkillInfo = void 0;
exports.registerSkillsCli = registerSkillsCli;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const skills_clawhub_js_1 = require("../agents/skills-clawhub.js");
const config_js_1 = require("../config/config.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const links_js_1 = require("../terminal/links.js");
const theme_js_1 = require("../terminal/theme.js");
const skills_cli_format_js_1 = require("./skills-cli.format.js");
var skills_cli_format_js_2 = require("./skills-cli.format.js");
Object.defineProperty(exports, "formatSkillInfo", { enumerable: true, get: function () { return skills_cli_format_js_2.formatSkillInfo; } });
Object.defineProperty(exports, "formatSkillsCheck", { enumerable: true, get: function () { return skills_cli_format_js_2.formatSkillsCheck; } });
Object.defineProperty(exports, "formatSkillsList", { enumerable: true, get: function () { return skills_cli_format_js_2.formatSkillsList; } });
async function loadSkillsStatusReport() {
    const config = (0, config_js_1.loadConfig)();
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(config, (0, agent_scope_js_1.resolveDefaultAgentId)(config));
    const { buildWorkspaceSkillStatus } = await Promise.resolve().then(() => __importStar(require("../agents/skills-status.js")));
    return buildWorkspaceSkillStatus(workspaceDir, { config });
}
async function runSkillsAction(render) {
    try {
        const report = await loadSkillsStatusReport();
        runtime_js_1.defaultRuntime.writeStdout(render(report));
    }
    catch (err) {
        runtime_js_1.defaultRuntime.error(String(err));
        runtime_js_1.defaultRuntime.exit(1);
    }
}
function resolveActiveWorkspaceDir() {
    const config = (0, config_js_1.loadConfig)();
    return (0, agent_scope_js_1.resolveAgentWorkspaceDir)(config, (0, agent_scope_js_1.resolveDefaultAgentId)(config));
}
/**
 * Register the skills CLI commands
 */
function registerSkillsCli(program) {
    const skills = program
        .command("skills")
        .description("List and inspect available skills")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/skills", "docs.openclaw.ai/cli/skills")}\n`);
    skills
        .command("search")
        .description("Search ClawHub skills")
        .argument("[query...]", "Optional search query")
        .option("--limit <n>", "Max results", (value) => Number.parseInt(value, 10))
        .option("--json", "Output as JSON", false)
        .action(async (queryParts, opts) => {
        try {
            const results = await (0, skills_clawhub_js_1.searchSkillsFromClawHub)({
                query: (0, string_coerce_js_1.normalizeOptionalString)(queryParts.join(" ")),
                limit: opts.limit,
            });
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson({ results });
                return;
            }
            if (results.length === 0) {
                runtime_js_1.defaultRuntime.log("No ClawHub skills found.");
                return;
            }
            for (const entry of results) {
                const version = entry.version ? ` v${entry.version}` : "";
                const summary = entry.summary ? `  ${entry.summary}` : "";
                runtime_js_1.defaultRuntime.log(`${entry.slug}${version}  ${entry.displayName}${summary}`);
            }
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error(String(err));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
    skills
        .command("install")
        .description("Install a skill from ClawHub into the active workspace")
        .argument("<slug>", "ClawHub skill slug")
        .option("--version <version>", "Install a specific version")
        .option("--force", "Overwrite an existing workspace skill", false)
        .action(async (slug, opts) => {
        try {
            const workspaceDir = resolveActiveWorkspaceDir();
            const result = await (0, skills_clawhub_js_1.installSkillFromClawHub)({
                workspaceDir,
                slug,
                version: opts.version,
                force: Boolean(opts.force),
                logger: {
                    info: (message) => runtime_js_1.defaultRuntime.log(message),
                },
            });
            if (!result.ok) {
                runtime_js_1.defaultRuntime.error(result.error);
                runtime_js_1.defaultRuntime.exit(1);
                return;
            }
            runtime_js_1.defaultRuntime.log(`Installed ${result.slug}@${result.version} -> ${result.targetDir}`);
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error(String(err));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
    skills
        .command("update")
        .description("Update ClawHub-installed skills in the active workspace")
        .argument("[slug]", "Single skill slug")
        .option("--all", "Update all tracked ClawHub skills", false)
        .action(async (slug, opts) => {
        try {
            if (!slug && !opts.all) {
                runtime_js_1.defaultRuntime.error("Provide a skill slug or use --all.");
                runtime_js_1.defaultRuntime.exit(1);
                return;
            }
            if (slug && opts.all) {
                runtime_js_1.defaultRuntime.error("Use either a skill slug or --all.");
                runtime_js_1.defaultRuntime.exit(1);
                return;
            }
            const workspaceDir = resolveActiveWorkspaceDir();
            const tracked = await (0, skills_clawhub_js_1.readTrackedClawHubSkillSlugs)(workspaceDir);
            if (opts.all && tracked.length === 0) {
                runtime_js_1.defaultRuntime.log("No tracked ClawHub skills to update.");
                return;
            }
            const results = await (0, skills_clawhub_js_1.updateSkillsFromClawHub)({
                workspaceDir,
                slug,
                logger: {
                    info: (message) => runtime_js_1.defaultRuntime.log(message),
                },
            });
            for (const result of results) {
                if (!result.ok) {
                    runtime_js_1.defaultRuntime.error(result.error);
                    continue;
                }
                if (result.changed) {
                    runtime_js_1.defaultRuntime.log(`Updated ${result.slug}: ${result.previousVersion ?? "unknown"} -> ${result.version}`);
                    continue;
                }
                runtime_js_1.defaultRuntime.log(`${result.slug} already at ${result.version}`);
            }
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error(String(err));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
    skills
        .command("list")
        .description("List all available skills")
        .option("--json", "Output as JSON", false)
        .option("--eligible", "Show only eligible (ready to use) skills", false)
        .option("-v, --verbose", "Show more details including missing requirements", false)
        .action(async (opts) => {
        await runSkillsAction((report) => (0, skills_cli_format_js_1.formatSkillsList)(report, opts));
    });
    skills
        .command("info")
        .description("Show detailed information about a skill")
        .argument("<name>", "Skill name")
        .option("--json", "Output as JSON", false)
        .action(async (name, opts) => {
        await runSkillsAction((report) => (0, skills_cli_format_js_1.formatSkillInfo)(report, name, opts));
    });
    skills
        .command("check")
        .description("Check which skills are ready vs missing requirements")
        .option("--json", "Output as JSON", false)
        .action(async (opts) => {
        await runSkillsAction((report) => (0, skills_cli_format_js_1.formatSkillsCheck)(report, opts));
    });
    // Default action (no subcommand) - show list
    skills.action(async () => {
        await runSkillsAction((report) => (0, skills_cli_format_js_1.formatSkillsList)(report, {}));
    });
}
