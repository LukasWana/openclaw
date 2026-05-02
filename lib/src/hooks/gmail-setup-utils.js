"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetGmailSetupUtilsCachesForTest = resetGmailSetupUtilsCachesForTest;
exports.resolvePythonExecutablePath = resolvePythonExecutablePath;
exports.ensureDependency = ensureDependency;
exports.ensureGcloudAuth = ensureGcloudAuth;
exports.runGcloud = runGcloud;
exports.ensureTopic = ensureTopic;
exports.ensureSubscription = ensureSubscription;
exports.ensureTailscaleEndpoint = ensureTailscaleEndpoint;
exports.resolveProjectIdFromGogCredentials = resolveProjectIdFromGogCredentials;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const skills_js_1 = require("../agents/skills.js");
const errors_js_1 = require("../infra/errors.js");
const exec_js_1 = require("../process/exec.js");
const utils_js_1 = require("../utils.js");
const gmail_js_1 = require("./gmail.js");
let cachedPythonPath;
const MAX_OUTPUT_CHARS = 800;
function resetGmailSetupUtilsCachesForTest() {
    cachedPythonPath = undefined;
}
function trimOutput(value) {
    const trimmed = value.trim();
    if (!trimmed) {
        return "";
    }
    if (trimmed.length <= MAX_OUTPUT_CHARS) {
        return trimmed;
    }
    return `${trimmed.slice(0, MAX_OUTPUT_CHARS)}…`;
}
function formatCommandResultInternal(command, result, statusLabel) {
    const code = result.code ?? "null";
    const signal = result.signal ? `, signal=${result.signal}` : "";
    const killed = result.killed ? ", killed=true" : "";
    const stderr = trimOutput(result.stderr);
    const stdout = trimOutput(result.stdout);
    const lines = [`${command} ${statusLabel} (code=${code}${signal}${killed})`];
    if (stderr) {
        lines.push(`stderr: ${stderr}`);
    }
    if (stdout) {
        lines.push(`stdout: ${stdout}`);
    }
    return lines.join("\n");
}
function formatCommandFailure(command, result) {
    return formatCommandResultInternal(command, result, "failed");
}
function formatCommandResult(command, result) {
    return formatCommandResultInternal(command, result, "exited");
}
function formatJsonParseFailure(command, result, err) {
    const reason = (0, errors_js_1.formatErrorMessage)(err);
    return `${command} returned invalid JSON: ${reason}\n${formatCommandResult(command, result)}`;
}
function formatCommand(command, args) {
    return [command, ...args].join(" ");
}
function findExecutablesOnPath(bins) {
    const pathEnv = process.env.PATH ?? "";
    const parts = pathEnv.split(node_path_1.default.delimiter).filter(Boolean);
    const seen = new Set();
    const matches = [];
    for (const part of parts) {
        for (const bin of bins) {
            const candidate = node_path_1.default.join(part, bin);
            if (seen.has(candidate)) {
                continue;
            }
            try {
                node_fs_1.default.accessSync(candidate, node_fs_1.default.constants.X_OK);
                matches.push(candidate);
                seen.add(candidate);
            }
            catch {
                // keep scanning
            }
        }
    }
    return matches;
}
function ensurePathIncludes(dirPath, position) {
    const pathEnv = process.env.PATH ?? "";
    const parts = pathEnv.split(node_path_1.default.delimiter).filter(Boolean);
    if (parts.includes(dirPath)) {
        return;
    }
    const next = position === "prepend" ? [dirPath, ...parts] : [...parts, dirPath];
    process.env.PATH = next.join(node_path_1.default.delimiter);
}
function ensureGcloudOnPath() {
    if ((0, skills_js_1.hasBinary)("gcloud")) {
        return true;
    }
    const candidates = [
        "/opt/homebrew/share/google-cloud-sdk/bin/gcloud",
        "/usr/local/share/google-cloud-sdk/bin/gcloud",
        "/opt/homebrew/Caskroom/google-cloud-sdk/latest/google-cloud-sdk/bin/gcloud",
        "/usr/local/Caskroom/google-cloud-sdk/latest/google-cloud-sdk/bin/gcloud",
    ];
    for (const candidate of candidates) {
        try {
            node_fs_1.default.accessSync(candidate, node_fs_1.default.constants.X_OK);
            ensurePathIncludes(node_path_1.default.dirname(candidate), "append");
            return true;
        }
        catch {
            // keep scanning
        }
    }
    return false;
}
async function resolvePythonExecutablePath() {
    if (cachedPythonPath !== undefined) {
        return cachedPythonPath ?? undefined;
    }
    const candidates = findExecutablesOnPath(["python3", "python"]);
    for (const candidate of candidates) {
        const res = await (0, exec_js_1.runCommandWithTimeout)([candidate, "-c", "import os, sys; print(os.path.realpath(sys.executable))"], { timeoutMs: 2000 });
        if (res.code !== 0) {
            continue;
        }
        const resolved = res.stdout.trim().split(/\s+/)[0];
        if (!resolved) {
            continue;
        }
        try {
            node_fs_1.default.accessSync(resolved, node_fs_1.default.constants.X_OK);
            cachedPythonPath = resolved;
            return resolved;
        }
        catch {
            // keep scanning
        }
    }
    cachedPythonPath = null;
    return undefined;
}
async function gcloudEnv() {
    if (process.env.CLOUDSDK_PYTHON) {
        return undefined;
    }
    const pythonPath = await resolvePythonExecutablePath();
    if (!pythonPath) {
        return undefined;
    }
    return { CLOUDSDK_PYTHON: pythonPath };
}
async function runGcloudCommand(args, timeoutMs) {
    return await (0, exec_js_1.runCommandWithTimeout)(["gcloud", ...args], {
        timeoutMs,
        env: await gcloudEnv(),
    });
}
async function ensureDependency(bin, brewArgs) {
    if (bin === "gcloud" && ensureGcloudOnPath()) {
        return;
    }
    if ((0, skills_js_1.hasBinary)(bin)) {
        return;
    }
    if (process.platform !== "darwin") {
        throw new Error(`${bin} not installed; install it and retry`);
    }
    if (!(0, skills_js_1.hasBinary)("brew")) {
        throw new Error("Homebrew not installed (install brew and retry)");
    }
    const brewEnv = bin === "gcloud" ? await gcloudEnv() : undefined;
    const result = await (0, exec_js_1.runCommandWithTimeout)(["brew", "install", ...brewArgs], {
        timeoutMs: 600000,
        env: brewEnv,
    });
    if (result.code !== 0) {
        throw new Error(`brew install failed for ${bin}: ${result.stderr || result.stdout}`);
    }
    if (!(0, skills_js_1.hasBinary)(bin)) {
        throw new Error(`${bin} still not available after brew install`);
    }
}
async function ensureGcloudAuth() {
    const res = await runGcloudCommand(["auth", "list", "--filter", "status:ACTIVE", "--format", "value(account)"], 30000);
    if (res.code === 0 && res.stdout.trim()) {
        return;
    }
    const login = await runGcloudCommand(["auth", "login"], 600000);
    if (login.code !== 0) {
        throw new Error(login.stderr || "gcloud auth login failed");
    }
}
async function runGcloud(args) {
    const result = await runGcloudCommand(args, 120000);
    if (result.code !== 0) {
        throw new Error(result.stderr || result.stdout || "gcloud command failed");
    }
    return result;
}
async function ensureTopic(projectId, topicName) {
    const describe = await runGcloudCommand(["pubsub", "topics", "describe", topicName, "--project", projectId], 30000);
    if (describe.code === 0) {
        return;
    }
    await runGcloud(["pubsub", "topics", "create", topicName, "--project", projectId]);
}
async function ensureSubscription(projectId, subscription, topicName, pushEndpoint) {
    const describe = await runGcloudCommand(["pubsub", "subscriptions", "describe", subscription, "--project", projectId], 30000);
    if (describe.code === 0) {
        await runGcloud([
            "pubsub",
            "subscriptions",
            "update",
            subscription,
            "--project",
            projectId,
            "--push-endpoint",
            pushEndpoint,
        ]);
        return;
    }
    await runGcloud([
        "pubsub",
        "subscriptions",
        "create",
        subscription,
        "--project",
        projectId,
        "--topic",
        topicName,
        "--push-endpoint",
        pushEndpoint,
    ]);
}
async function ensureTailscaleEndpoint(params) {
    if (params.mode === "off") {
        return "";
    }
    const statusArgs = ["status", "--json"];
    const statusCommand = formatCommand("tailscale", statusArgs);
    const status = await (0, exec_js_1.runCommandWithTimeout)(["tailscale", ...statusArgs], {
        timeoutMs: 30000,
    });
    if (status.code !== 0) {
        throw new Error(formatCommandFailure(statusCommand, status));
    }
    let parsed;
    try {
        parsed = JSON.parse(status.stdout);
    }
    catch (err) {
        throw new Error(formatJsonParseFailure(statusCommand, status, err), { cause: err });
    }
    const dnsName = parsed.Self?.DNSName?.replace(/\.$/, "");
    if (!dnsName) {
        throw new Error("tailscale DNS name missing; run tailscale up");
    }
    const target = typeof params.target === "string" && params.target.trim().length > 0
        ? params.target.trim()
        : params.port
            ? String(params.port)
            : "";
    if (!target) {
        throw new Error("tailscale target missing; set a port or target URL");
    }
    const pathArg = (0, gmail_js_1.normalizeServePath)(params.path);
    const funnelArgs = [params.mode, "--bg", "--set-path", pathArg, "--yes", target];
    const funnelCommand = formatCommand("tailscale", funnelArgs);
    const funnelResult = await (0, exec_js_1.runCommandWithTimeout)(["tailscale", ...funnelArgs], {
        timeoutMs: 30000,
    });
    if (funnelResult.code !== 0) {
        throw new Error(formatCommandFailure(funnelCommand, funnelResult));
    }
    const baseUrl = `https://${dnsName}${pathArg}`;
    // Funnel/serve strips pathArg before proxying; keep it only in the public URL.
    return params.token ? `${baseUrl}?token=${params.token}` : baseUrl;
}
async function resolveProjectIdFromGogCredentials() {
    const candidates = gogCredentialsPaths();
    for (const candidate of candidates) {
        if (!node_fs_1.default.existsSync(candidate)) {
            continue;
        }
        try {
            const raw = node_fs_1.default.readFileSync(candidate, "utf-8");
            const parsed = JSON.parse(raw);
            const clientId = extractGogClientId(parsed);
            const projectNumber = extractProjectNumber(clientId);
            if (!projectNumber) {
                continue;
            }
            const res = await runGcloudCommand([
                "projects",
                "list",
                "--filter",
                `projectNumber=${projectNumber}`,
                "--format",
                "value(projectId)",
            ], 30000);
            if (res.code !== 0) {
                continue;
            }
            const projectId = res.stdout.trim().split(/\s+/)[0];
            if (projectId) {
                return projectId;
            }
        }
        catch {
            // keep scanning
        }
    }
    return null;
}
function gogCredentialsPaths() {
    const paths = [];
    const xdg = process.env.XDG_CONFIG_HOME;
    if (xdg) {
        paths.push(node_path_1.default.join(xdg, "gogcli", "credentials.json"));
    }
    paths.push((0, utils_js_1.resolveUserPath)("~/.config/gogcli/credentials.json"));
    if (process.platform === "darwin") {
        paths.push((0, utils_js_1.resolveUserPath)("~/Library/Application Support/gogcli/credentials.json"));
    }
    return paths;
}
function extractGogClientId(parsed) {
    const installed = parsed.installed;
    const web = parsed.web;
    const candidate = installed?.client_id || web?.client_id || parsed.client_id || "";
    return typeof candidate === "string" ? candidate : null;
}
function extractProjectNumber(clientId) {
    if (!clientId) {
        return null;
    }
    const match = clientId.match(/^(\d+)-/);
    return match?.[1] ?? null;
}
