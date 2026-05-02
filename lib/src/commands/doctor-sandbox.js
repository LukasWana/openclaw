"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.maybeRepairSandboxImages = maybeRepairSandboxImages;
exports.noteSandboxScopeWarnings = noteSandboxScopeWarnings;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const sandbox_js_1 = require("../agents/sandbox.js");
const exec_js_1 = require("../process/exec.js");
const note_js_1 = require("../terminal/note.js");
function resolveSandboxScript(scriptRel) {
    const candidates = new Set();
    candidates.add(process.cwd());
    const argv1 = process.argv[1];
    if (argv1) {
        const normalized = node_path_1.default.resolve(argv1);
        candidates.add(node_path_1.default.resolve(node_path_1.default.dirname(normalized), ".."));
        candidates.add(node_path_1.default.resolve(node_path_1.default.dirname(normalized)));
    }
    for (const root of candidates) {
        const scriptPath = node_path_1.default.join(root, scriptRel);
        if (node_fs_1.default.existsSync(scriptPath)) {
            return { scriptPath, cwd: root };
        }
    }
    return null;
}
async function runSandboxScript(scriptRel, runtime) {
    const script = resolveSandboxScript(scriptRel);
    if (!script) {
        (0, note_js_1.note)(`Unable to locate ${scriptRel}. Run it from the repo root.`, "Sandbox");
        return false;
    }
    runtime.log(`Running ${scriptRel}...`);
    const result = await (0, exec_js_1.runCommandWithTimeout)(["bash", script.scriptPath], {
        timeoutMs: 20 * 60 * 1000,
        cwd: script.cwd,
    });
    if (result.code !== 0) {
        runtime.error(`Failed running ${scriptRel}: ${result.stderr.trim() || result.stdout.trim() || "unknown error"}`);
        return false;
    }
    runtime.log(`Completed ${scriptRel}.`);
    return true;
}
async function isDockerAvailable() {
    try {
        await (0, exec_js_1.runExec)("docker", ["version", "--format", "{{.Server.Version}}"], {
            timeoutMs: 5000,
        });
        return true;
    }
    catch {
        return false;
    }
}
async function dockerImageExists(image) {
    try {
        await (0, exec_js_1.runExec)("docker", ["image", "inspect", image], { timeoutMs: 5000 });
        return true;
    }
    catch (error) {
        const stderr = error?.stderr ||
            error?.message ||
            "";
        if (stderr.includes("No such image")) {
            return false;
        }
        throw error;
    }
}
function resolveSandboxDockerImage(cfg) {
    const image = cfg.agents?.defaults?.sandbox?.docker?.image?.trim();
    return image ? image : sandbox_js_1.DEFAULT_SANDBOX_IMAGE;
}
function resolveSandboxBackend(cfg) {
    const backend = cfg.agents?.defaults?.sandbox?.backend?.trim();
    return backend || "docker";
}
function resolveSandboxBrowserImage(cfg) {
    const image = cfg.agents?.defaults?.sandbox?.browser?.image?.trim();
    return image ? image : sandbox_js_1.DEFAULT_SANDBOX_BROWSER_IMAGE;
}
function updateSandboxDockerImage(cfg, image) {
    return {
        ...cfg,
        agents: {
            ...cfg.agents,
            defaults: {
                ...cfg.agents?.defaults,
                sandbox: {
                    ...cfg.agents?.defaults?.sandbox,
                    docker: {
                        ...cfg.agents?.defaults?.sandbox?.docker,
                        image,
                    },
                },
            },
        },
    };
}
function updateSandboxBrowserImage(cfg, image) {
    return {
        ...cfg,
        agents: {
            ...cfg.agents,
            defaults: {
                ...cfg.agents?.defaults,
                sandbox: {
                    ...cfg.agents?.defaults?.sandbox,
                    browser: {
                        ...cfg.agents?.defaults?.sandbox?.browser,
                        image,
                    },
                },
            },
        },
    };
}
async function handleMissingSandboxImage(params, runtime, prompter) {
    const exists = await dockerImageExists(params.image);
    if (exists) {
        return;
    }
    const buildHint = params.buildScript
        ? `Build it with ${params.buildScript}.`
        : "Build or pull it first.";
    (0, note_js_1.note)(`Sandbox ${params.kind} image missing: ${params.image}. ${buildHint}`, "Sandbox");
    let built = false;
    if (params.buildScript) {
        const build = await prompter.confirmRuntimeRepair({
            message: `Build ${params.kind} sandbox image now?`,
            initialValue: true,
        });
        if (build) {
            built = await runSandboxScript(params.buildScript, runtime);
        }
    }
    if (built) {
        return;
    }
}
async function maybeRepairSandboxImages(cfg, runtime, prompter) {
    const sandbox = cfg.agents?.defaults?.sandbox;
    const mode = sandbox?.mode ?? "off";
    if (!sandbox || mode === "off") {
        return cfg;
    }
    const backend = resolveSandboxBackend(cfg);
    if (backend !== "docker") {
        if (sandbox.browser?.enabled) {
            (0, note_js_1.note)(`Sandbox backend "${backend}" selected. Docker browser health checks are skipped; browser sandbox currently requires the docker backend.`, "Sandbox");
        }
        return cfg;
    }
    const dockerAvailable = await isDockerAvailable();
    if (!dockerAvailable) {
        const lines = [
            `Sandbox mode is enabled (mode: "${mode}") but Docker is not available.`,
            "Docker is required for sandbox mode to function.",
            "Isolated sessions (cron jobs, sub-agents) will fail without Docker.",
            "",
            "Options:",
            "- Install Docker and restart the gateway",
            "- Disable sandbox mode: openclaw config set agents.defaults.sandbox.mode off",
        ];
        (0, note_js_1.note)(lines.join("\n"), "Sandbox");
        return cfg;
    }
    let next = cfg;
    const changes = [];
    const dockerImage = resolveSandboxDockerImage(cfg);
    await handleMissingSandboxImage({
        kind: "base",
        image: dockerImage,
        buildScript: dockerImage === sandbox_js_1.DEFAULT_SANDBOX_COMMON_IMAGE
            ? "scripts/sandbox-common-setup.sh"
            : dockerImage === sandbox_js_1.DEFAULT_SANDBOX_IMAGE
                ? "scripts/sandbox-setup.sh"
                : undefined,
        updateConfig: (image) => {
            next = updateSandboxDockerImage(next, image);
            changes.push(`Updated agents.defaults.sandbox.docker.image → ${image}`);
        },
    }, runtime, prompter);
    if (sandbox.browser?.enabled) {
        await handleMissingSandboxImage({
            kind: "browser",
            image: resolveSandboxBrowserImage(cfg),
            buildScript: "scripts/sandbox-browser-setup.sh",
            updateConfig: (image) => {
                next = updateSandboxBrowserImage(next, image);
                changes.push(`Updated agents.defaults.sandbox.browser.image → ${image}`);
            },
        }, runtime, prompter);
    }
    if (changes.length > 0) {
        (0, note_js_1.note)(changes.join("\n"), "Doctor changes");
    }
    return next;
}
function noteSandboxScopeWarnings(cfg) {
    const globalSandbox = cfg.agents?.defaults?.sandbox;
    const agents = Array.isArray(cfg.agents?.list) ? cfg.agents.list : [];
    const warnings = [];
    for (const agent of agents) {
        const agentId = agent.id;
        const agentSandbox = agent.sandbox;
        if (!agentSandbox) {
            continue;
        }
        const scope = (0, sandbox_js_1.resolveSandboxScope)({
            scope: agentSandbox.scope ?? globalSandbox?.scope,
        });
        if (scope !== "shared") {
            continue;
        }
        const overrides = [];
        if (agentSandbox.docker && Object.keys(agentSandbox.docker).length > 0) {
            overrides.push("docker");
        }
        if (agentSandbox.browser && Object.keys(agentSandbox.browser).length > 0) {
            overrides.push("browser");
        }
        if (agentSandbox.prune && Object.keys(agentSandbox.prune).length > 0) {
            overrides.push("prune");
        }
        if (overrides.length === 0) {
            continue;
        }
        warnings.push([
            `- agents.list (id "${agentId}") sandbox ${overrides.join("/")} overrides ignored.`,
            `  scope resolves to "shared".`,
        ].join("\n"));
    }
    if (warnings.length > 0) {
        (0, note_js_1.note)(warnings.join("\n"), "Sandbox");
    }
}
