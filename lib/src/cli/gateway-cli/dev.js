"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureDevGatewayConfig = ensureDevGatewayConfig;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const workspace_templates_js_1 = require("../../agents/workspace-templates.js");
const workspace_js_1 = require("../../agents/workspace.js");
const onboard_helpers_js_1 = require("../../commands/onboard-helpers.js");
const config_js_1 = require("../../config/config.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const DEV_IDENTITY_NAME = "C3-PO";
const DEV_IDENTITY_THEME = "protocol droid";
const DEV_IDENTITY_EMOJI = "🤖";
const DEV_AGENT_WORKSPACE_SUFFIX = "dev";
async function loadDevTemplate(name, fallback) {
    try {
        const templateDir = await (0, workspace_templates_js_1.resolveWorkspaceTemplateDir)();
        const raw = await node_fs_1.default.promises.readFile(node_path_1.default.join(templateDir, name), "utf-8");
        if (!raw.startsWith("---")) {
            return raw;
        }
        const endIndex = raw.indexOf("\n---", 3);
        if (endIndex === -1) {
            return raw;
        }
        return raw.slice(endIndex + "\n---".length).replace(/^\s+/, "");
    }
    catch {
        return fallback;
    }
}
const resolveDevWorkspaceDir = (env = process.env) => {
    const baseDir = (0, workspace_js_1.resolveDefaultAgentWorkspaceDir)(env, node_os_1.default.homedir);
    const profile = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(env.OPENCLAW_PROFILE);
    if (profile === "dev") {
        return baseDir;
    }
    return `${baseDir}-${DEV_AGENT_WORKSPACE_SUFFIX}`;
};
async function writeFileIfMissing(filePath, content) {
    try {
        await node_fs_1.default.promises.writeFile(filePath, content, {
            encoding: "utf-8",
            flag: "wx",
        });
    }
    catch (err) {
        const anyErr = err;
        if (anyErr.code !== "EEXIST") {
            throw err;
        }
    }
}
async function ensureDevWorkspace(dir) {
    const resolvedDir = (0, utils_js_1.resolveUserPath)(dir);
    await node_fs_1.default.promises.mkdir(resolvedDir, { recursive: true });
    const [agents, soul, tools, identity, user] = await Promise.all([
        loadDevTemplate("AGENTS.dev.md", `# AGENTS.md - OpenClaw Dev Workspace\n\nDefault dev workspace for openclaw gateway --dev.\n`),
        loadDevTemplate("SOUL.dev.md", `# SOUL.md - Dev Persona\n\nProtocol droid for debugging and operations.\n`),
        loadDevTemplate("TOOLS.dev.md", `# TOOLS.md - User Tool Notes (editable)\n\nAdd your local tool notes here.\n`),
        loadDevTemplate("IDENTITY.dev.md", `# IDENTITY.md - Agent Identity\n\n- Name: ${DEV_IDENTITY_NAME}\n- Creature: protocol droid\n- Vibe: ${DEV_IDENTITY_THEME}\n- Emoji: ${DEV_IDENTITY_EMOJI}\n`),
        loadDevTemplate("USER.dev.md", `# USER.md - User Profile\n\n- Name:\n- Preferred address:\n- Notes:\n`),
    ]);
    await writeFileIfMissing(node_path_1.default.join(resolvedDir, "AGENTS.md"), agents);
    await writeFileIfMissing(node_path_1.default.join(resolvedDir, "SOUL.md"), soul);
    await writeFileIfMissing(node_path_1.default.join(resolvedDir, "TOOLS.md"), tools);
    await writeFileIfMissing(node_path_1.default.join(resolvedDir, "IDENTITY.md"), identity);
    await writeFileIfMissing(node_path_1.default.join(resolvedDir, "USER.md"), user);
}
async function ensureDevGatewayConfig(opts) {
    const workspace = resolveDevWorkspaceDir();
    if (opts.reset) {
        await (0, onboard_helpers_js_1.handleReset)("full", workspace, runtime_js_1.defaultRuntime);
    }
    const io = (0, config_js_1.createConfigIO)();
    const configPath = io.configPath;
    const configExists = node_fs_1.default.existsSync(configPath);
    if (!opts.reset && configExists) {
        return;
    }
    await (0, config_js_1.writeConfigFile)({
        gateway: {
            mode: "local",
            bind: "loopback",
        },
        agents: {
            defaults: {
                workspace,
                skipBootstrap: true,
            },
            list: [
                {
                    id: "dev",
                    default: true,
                    workspace,
                    identity: {
                        name: DEV_IDENTITY_NAME,
                        theme: DEV_IDENTITY_THEME,
                        emoji: DEV_IDENTITY_EMOJI,
                    },
                },
            ],
        },
    });
    await ensureDevWorkspace(workspace);
    runtime_js_1.defaultRuntime.log(`Dev config ready: ${(0, utils_js_1.shortenHomePath)(configPath)}`);
    runtime_js_1.defaultRuntime.log(`Dev workspace ready: ${(0, utils_js_1.shortenHomePath)((0, utils_js_1.resolveUserPath)(workspace))}`);
}
