"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildExportSessionReply = buildExportSessionReply;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
const paths_js_1 = require("../../config/sessions/paths.js");
const store_js_1 = require("../../config/sessions/store.js");
const errors_js_1 = require("../../infra/errors.js");
const session_key_js_1 = require("../../routing/session-key.js");
const commands_system_prompt_js_1 = require("./commands-system-prompt.js");
// Export HTML templates are bundled with this module
const EXPORT_HTML_DIR = node_path_1.default.join(node_path_1.default.dirname((0, node_url_1.fileURLToPath)(import.meta.url)), "export-html");
function loadTemplate(fileName) {
    return node_fs_1.default.readFileSync(node_path_1.default.join(EXPORT_HTML_DIR, fileName), "utf-8");
}
function generateHtml(sessionData) {
    const template = loadTemplate("template.html");
    const templateCss = loadTemplate("template.css");
    const templateJs = loadTemplate("template.js");
    const markedJs = loadTemplate(node_path_1.default.join("vendor", "marked.min.js"));
    const hljsJs = loadTemplate(node_path_1.default.join("vendor", "highlight.min.js"));
    // Use pi-mono dark theme colors (matching their theme/dark.json)
    const themeVars = `
    --cyan: #00d7ff;
    --blue: #5f87ff;
    --green: #b5bd68;
    --red: #cc6666;
    --yellow: #ffff00;
    --gray: #808080;
    --dimGray: #666666;
    --darkGray: #505050;
    --accent: #8abeb7;
    --selectedBg: #3a3a4a;
    --userMsgBg: #343541;
    --toolPendingBg: #282832;
    --toolSuccessBg: #283228;
    --toolErrorBg: #3c2828;
    --customMsgBg: #2d2838;
    --text: #e0e0e0;
    --dim: #666666;
    --muted: #808080;
    --border: #5f87ff;
    --borderAccent: #00d7ff;
    --borderMuted: #505050;
    --success: #b5bd68;
    --error: #cc6666;
    --warning: #ffff00;
    --thinkingText: #808080;
    --userMessageBg: #343541;
    --userMessageText: #e0e0e0;
    --customMessageBg: #2d2838;
    --customMessageText: #e0e0e0;
    --customMessageLabel: #9575cd;
    --toolTitle: #e0e0e0;
    --toolOutput: #808080;
    --mdHeading: #f0c674;
    --mdLink: #81a2be;
    --mdLinkUrl: #666666;
    --mdCode: #8abeb7;
    --mdCodeBlock: #b5bd68;
  `;
    const bodyBg = "#1e1e28";
    const containerBg = "#282832";
    const infoBg = "#343541";
    // Base64 encode session data
    const sessionDataBase64 = Buffer.from(JSON.stringify(sessionData)).toString("base64");
    // Build CSS with theme variables
    const css = templateCss
        .replace("/* {{THEME_VARS}} */", themeVars.trim())
        .replace("/* {{BODY_BG_DECL}} */", `--body-bg: ${bodyBg};`)
        .replace("/* {{CONTAINER_BG_DECL}} */", `--container-bg: ${containerBg};`)
        .replace("/* {{INFO_BG_DECL}} */", `--info-bg: ${infoBg};`);
    return template
        .replace("{{CSS}}", css)
        .replace("{{JS}}", templateJs)
        .replace("{{SESSION_DATA}}", sessionDataBase64)
        .replace("{{MARKED_JS}}", markedJs)
        .replace("{{HIGHLIGHT_JS}}", hljsJs);
}
function parseExportArgs(commandBodyNormalized) {
    const normalized = commandBodyNormalized.trim();
    if (normalized === "/export-session" || normalized === "/export") {
        return {};
    }
    const args = normalized.replace(/^\/(export-session|export)\s*/, "").trim();
    // First non-flag argument is the output path
    const outputPath = args.split(/\s+/).find((part) => !part.startsWith("-"));
    return { outputPath };
}
async function buildExportSessionReply(params) {
    const args = parseExportArgs(params.command.commandBodyNormalized);
    // 1. Resolve target session entry and session file from the canonical target store.
    const targetAgentId = (0, session_key_js_1.resolveAgentIdFromSessionKey)(params.sessionKey) || params.agentId;
    const storePath = params.storePath ?? (0, paths_js_1.resolveDefaultSessionStorePath)(targetAgentId);
    const store = (0, store_js_1.loadSessionStore)(storePath, { skipCache: true });
    const entry = store[params.sessionKey];
    if (!entry?.sessionId) {
        return { text: `❌ Session not found: ${params.sessionKey}` };
    }
    let sessionFile;
    try {
        sessionFile = (0, paths_js_1.resolveSessionFilePath)(entry.sessionId, entry, (0, paths_js_1.resolveSessionFilePathOptions)({ agentId: targetAgentId, storePath }));
    }
    catch (err) {
        return {
            text: `❌ Failed to resolve session file: ${(0, errors_js_1.formatErrorMessage)(err)}`,
        };
    }
    if (!node_fs_1.default.existsSync(sessionFile)) {
        return { text: `❌ Session file not found: ${sessionFile}` };
    }
    // 2. Load session entries
    const sessionManager = pi_coding_agent_1.SessionManager.open(sessionFile);
    const entries = sessionManager.getEntries();
    const header = sessionManager.getHeader();
    const leafId = sessionManager.getLeafId();
    // 3. Build full system prompt
    const { systemPrompt, tools } = await (0, commands_system_prompt_js_1.resolveCommandsSystemPromptBundle)({
        ...params,
        sessionEntry: entry,
    });
    // 4. Prepare session data
    const sessionData = {
        header,
        entries,
        leafId,
        systemPrompt,
        tools: tools.map((t) => ({
            name: t.name,
            description: t.description,
            parameters: t.parameters,
        })),
    };
    // 5. Generate HTML
    const html = generateHtml(sessionData);
    // 6. Determine output path
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const defaultFileName = `openclaw-session-${entry.sessionId.slice(0, 8)}-${timestamp}.html`;
    const outputPath = args.outputPath
        ? node_path_1.default.resolve(args.outputPath.startsWith("~")
            ? args.outputPath.replace("~", process.env.HOME ?? "")
            : args.outputPath)
        : node_path_1.default.join(params.workspaceDir, defaultFileName);
    // Ensure directory exists
    const outputDir = node_path_1.default.dirname(outputPath);
    if (!node_fs_1.default.existsSync(outputDir)) {
        node_fs_1.default.mkdirSync(outputDir, { recursive: true });
    }
    // 7. Write file
    node_fs_1.default.writeFileSync(outputPath, html, "utf-8");
    const relativePath = node_path_1.default.relative(params.workspaceDir, outputPath);
    const displayPath = relativePath.startsWith("..") ? outputPath : relativePath;
    return {
        text: [
            "✅ Session exported!",
            "",
            `📄 File: ${displayPath}`,
            `📊 Entries: ${entries.length}`,
            `🧠 System prompt: ${systemPrompt.length.toLocaleString()} chars`,
            `🔧 Tools: ${tools.length}`,
        ].join("\n"),
    };
}
