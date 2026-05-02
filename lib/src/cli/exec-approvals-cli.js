"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerExecApprovalsCli = registerExecApprovalsCli;
const promises_1 = __importDefault(require("node:fs/promises"));
const json5_1 = __importDefault(require("json5"));
const config_js_1 = require("../config/config.js");
const errors_js_1 = require("../infra/errors.js");
const exec_approvals_effective_js_1 = require("../infra/exec-approvals-effective.js");
const exec_approvals_js_1 = require("../infra/exec-approvals.js");
const format_relative_ts_1 = require("../infra/format-time/format-relative.ts");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const ansi_js_1 = require("../terminal/ansi.js");
const links_js_1 = require("../terminal/links.js");
const table_js_1 = require("../terminal/table.js");
const theme_js_1 = require("../terminal/theme.js");
const gateway_rpc_js_1 = require("./gateway-rpc.js");
const rpc_js_1 = require("./nodes-cli/rpc.js");
const APPROVALS_GET_DEFAULT_TIMEOUT_MS = 60000;
async function readStdin() {
    const chunks = [];
    for await (const chunk of process.stdin) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    return Buffer.concat(chunks).toString("utf8");
}
async function resolveTargetNodeId(opts) {
    if (opts.gateway) {
        return null;
    }
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(opts.node) ?? "";
    if (!raw) {
        return null;
    }
    return await (0, rpc_js_1.resolveNodeId)(opts, raw);
}
async function loadSnapshot(opts, nodeId) {
    const method = nodeId ? "exec.approvals.node.get" : "exec.approvals.get";
    const params = nodeId ? { nodeId } : {};
    const snapshot = (await (0, gateway_rpc_js_1.callGatewayFromCli)(method, opts, params));
    return snapshot;
}
function loadSnapshotLocal() {
    const snapshot = (0, exec_approvals_js_1.readExecApprovalsSnapshot)();
    return {
        path: snapshot.path,
        exists: snapshot.exists,
        hash: snapshot.hash,
        file: snapshot.file,
    };
}
function saveSnapshotLocal(file) {
    (0, exec_approvals_js_1.saveExecApprovals)(file);
    return loadSnapshotLocal();
}
async function loadSnapshotTarget(opts) {
    if (!opts.gateway && !opts.node) {
        return { snapshot: loadSnapshotLocal(), nodeId: null, source: "local" };
    }
    const nodeId = await resolveTargetNodeId(opts);
    const snapshot = await loadSnapshot(opts, nodeId);
    return { snapshot, nodeId, source: nodeId ? "node" : "gateway" };
}
function exitWithError(message) {
    runtime_js_1.defaultRuntime.error(message);
    runtime_js_1.defaultRuntime.exit(1);
    throw new Error(message);
}
function requireTrimmedNonEmpty(value, message) {
    const trimmed = value.trim();
    if (!trimmed) {
        exitWithError(message);
    }
    return trimmed;
}
async function loadWritableSnapshotTarget(opts) {
    const { snapshot, nodeId, source } = await loadSnapshotTarget(opts);
    if (source === "local") {
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted("Writing local approvals."));
    }
    const targetLabel = source === "local" ? "local" : nodeId ? `node:${nodeId}` : "gateway";
    const baseHash = snapshot.hash;
    if (!baseHash) {
        exitWithError("Exec approvals hash missing; reload and retry.");
    }
    return { snapshot, nodeId, source, targetLabel, baseHash };
}
async function saveSnapshotTargeted(params) {
    const next = params.source === "local"
        ? saveSnapshotLocal(params.file)
        : await saveSnapshot(params.opts, params.nodeId, params.file, params.baseHash);
    if (params.opts.json) {
        runtime_js_1.defaultRuntime.writeJson(next, 0);
        return;
    }
    runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted(`Target: ${params.targetLabel}`));
    renderApprovalsSnapshot(next, params.targetLabel);
}
function formatCliError(err) {
    const msg = (0, errors_js_1.formatErrorMessage)(err);
    const firstLine = msg.includes("\n") ? msg.split("\n")[0] : msg;
    const safe = (0, ansi_js_1.sanitizeForLog)(firstLine);
    return safe.length > 300 ? `${safe.slice(0, 300)}...` : safe;
}
async function loadConfigForApprovalsTarget(params) {
    try {
        if (params.source === "local") {
            return { config: await (0, config_js_1.readBestEffortConfig)(), timedOut: false };
        }
        const snapshot = (await (0, gateway_rpc_js_1.callGatewayFromCli)("config.get", params.opts, {}));
        return {
            config: snapshot.config && typeof snapshot.config === "object" ? snapshot.config : null,
            timedOut: false,
        };
    }
    catch (err) {
        return {
            config: null,
            timedOut: /^gateway timeout after \d+ms\b/i.test(formatCliError(err)),
        };
    }
}
function buildEffectivePolicyReport(params) {
    const cfg = params.configLoad.config;
    const timeoutNote = params.configLoad.timedOut
        ? "Config fetch timed out. Re-run with a higher --timeout to inspect Effective Policy."
        : null;
    if (params.source === "node") {
        if (!cfg) {
            return {
                scopes: [],
                note: timeoutNote ??
                    "Gateway config unavailable. Node output above shows host approvals state only, and final runtime policy still intersects with gateway tools.exec.",
            };
        }
        return {
            scopes: (0, exec_approvals_effective_js_1.collectExecPolicyScopeSnapshots)({
                cfg,
                approvals: params.approvals,
                hostPath: params.hostPath,
            }),
            note: "Effective exec policy is the node host approvals file intersected with gateway tools.exec policy.",
        };
    }
    if (!cfg) {
        return {
            scopes: [],
            note: timeoutNote ?? "Config unavailable.",
        };
    }
    return {
        scopes: (0, exec_approvals_effective_js_1.collectExecPolicyScopeSnapshots)({
            cfg,
            approvals: params.approvals,
            hostPath: params.hostPath,
        }),
        note: "Effective exec policy is the host approvals file intersected with requested tools.exec policy.",
    };
}
function renderEffectivePolicy(params) {
    const rich = (0, theme_js_1.isRich)();
    const heading = (text) => (rich ? theme_js_1.theme.heading(text) : text);
    const muted = (text) => (rich ? theme_js_1.theme.muted(text) : text);
    if (params.report.scopes.length === 0 && !params.report.note) {
        return;
    }
    runtime_js_1.defaultRuntime.log("");
    runtime_js_1.defaultRuntime.log(heading("Effective Policy"));
    if (params.report.scopes.length === 0) {
        runtime_js_1.defaultRuntime.log(muted(params.report.note ?? "No effective policy details available."));
        return;
    }
    const rows = params.report.scopes.map((summary) => ({
        Scope: summary.scopeLabel,
        Requested: `security=${summary.security.requested} (${summary.security.requestedSource})\nask=${summary.ask.requested} (${summary.ask.requestedSource})`,
        Host: `security=${summary.security.host} (${summary.security.hostSource})\nask=${summary.ask.host} (${summary.ask.hostSource})\naskFallback=${summary.askFallback.effective} (${summary.askFallback.source})`,
        Effective: `security=${summary.security.effective}\nask=${summary.ask.effective}`,
        Notes: `${summary.security.note}; ${summary.ask.note}`,
    }));
    runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
        width: (0, table_js_1.getTerminalTableWidth)(),
        columns: [
            { key: "Scope", header: "Scope", minWidth: 12 },
            { key: "Requested", header: "Requested", minWidth: 24, flex: true },
            { key: "Host", header: "Host", minWidth: 24, flex: true },
            { key: "Effective", header: "Effective", minWidth: 16 },
            { key: "Notes", header: "Notes", minWidth: 20, flex: true },
        ],
        rows,
    }).trimEnd());
    runtime_js_1.defaultRuntime.log("");
    runtime_js_1.defaultRuntime.log(muted(`Precedence: ${params.report.note}`));
}
function renderApprovalsSnapshot(snapshot, targetLabel) {
    const rich = (0, theme_js_1.isRich)();
    const heading = (text) => (rich ? theme_js_1.theme.heading(text) : text);
    const muted = (text) => (rich ? theme_js_1.theme.muted(text) : text);
    const tableWidth = (0, table_js_1.getTerminalTableWidth)();
    const file = snapshot.file ?? { version: 1 };
    const defaults = file.defaults ?? {};
    const defaultsParts = [
        defaults.security ? `security=${defaults.security}` : null,
        defaults.ask ? `ask=${defaults.ask}` : null,
        defaults.askFallback ? `askFallback=${defaults.askFallback}` : null,
        typeof defaults.autoAllowSkills === "boolean"
            ? `autoAllowSkills=${defaults.autoAllowSkills ? "on" : "off"}`
            : null,
    ].filter(Boolean);
    const agents = file.agents ?? {};
    const allowlistRows = [];
    const now = Date.now();
    for (const [agentId, agent] of Object.entries(agents)) {
        const allowlist = Array.isArray(agent.allowlist) ? agent.allowlist : [];
        for (const entry of allowlist) {
            const pattern = (0, string_coerce_js_1.normalizeOptionalString)(entry?.pattern) ?? "";
            if (!pattern) {
                continue;
            }
            const lastUsedAt = typeof entry.lastUsedAt === "number" ? entry.lastUsedAt : null;
            allowlistRows.push({
                Target: targetLabel,
                Agent: agentId,
                Pattern: pattern,
                LastUsed: lastUsedAt ? (0, format_relative_ts_1.formatTimeAgo)(Math.max(0, now - lastUsedAt)) : muted("unknown"),
            });
        }
    }
    const summaryRows = [
        { Field: "Target", Value: targetLabel },
        { Field: "Path", Value: snapshot.path },
        { Field: "Exists", Value: snapshot.exists ? "yes" : "no" },
        { Field: "Hash", Value: snapshot.hash },
        { Field: "Version", Value: String(file.version ?? 1) },
        { Field: "Socket", Value: file.socket?.path ?? "default" },
        { Field: "Defaults", Value: defaultsParts.length > 0 ? defaultsParts.join(", ") : "none" },
        { Field: "Agents", Value: String(Object.keys(agents).length) },
        { Field: "Allowlist", Value: String(allowlistRows.length) },
    ];
    runtime_js_1.defaultRuntime.log(heading("Approvals"));
    runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
        width: tableWidth,
        columns: [
            { key: "Field", header: "Field", minWidth: 8 },
            { key: "Value", header: "Value", minWidth: 24, flex: true },
        ],
        rows: summaryRows,
    }).trimEnd());
    if (allowlistRows.length === 0) {
        runtime_js_1.defaultRuntime.log("");
        runtime_js_1.defaultRuntime.log(muted("No allowlist entries."));
        return;
    }
    runtime_js_1.defaultRuntime.log("");
    runtime_js_1.defaultRuntime.log(heading("Allowlist"));
    runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
        width: tableWidth,
        columns: [
            { key: "Target", header: "Target", minWidth: 10 },
            { key: "Agent", header: "Agent", minWidth: 8 },
            { key: "Pattern", header: "Pattern", minWidth: 20, flex: true },
            { key: "LastUsed", header: "Last Used", minWidth: 10 },
        ],
        rows: allowlistRows,
    }).trimEnd());
}
async function saveSnapshot(opts, nodeId, file, baseHash) {
    const method = nodeId ? "exec.approvals.node.set" : "exec.approvals.set";
    const params = nodeId ? { nodeId, file, baseHash } : { file, baseHash };
    const snapshot = (await (0, gateway_rpc_js_1.callGatewayFromCli)(method, opts, params));
    return snapshot;
}
function resolveAgentKey(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value) ?? "";
    return trimmed ? trimmed : "*";
}
function normalizeAllowlistEntry(entry) {
    const pattern = (0, string_coerce_js_1.normalizeOptionalString)(entry?.pattern) ?? "";
    return pattern ? pattern : null;
}
function ensureAgent(file, agentKey) {
    const agents = file.agents ?? {};
    const entry = agents[agentKey] ?? {};
    file.agents = agents;
    return entry;
}
function isEmptyAgent(agent) {
    const allowlist = Array.isArray(agent.allowlist) ? agent.allowlist : [];
    return (!agent.security &&
        !agent.ask &&
        !agent.askFallback &&
        agent.autoAllowSkills === undefined &&
        allowlist.length === 0);
}
async function loadWritableAllowlistAgent(opts) {
    const { snapshot, nodeId, source, targetLabel, baseHash } = await loadWritableSnapshotTarget(opts);
    const file = snapshot.file ?? { version: 1 };
    file.version = 1;
    const agentKey = resolveAgentKey(opts.agent);
    const agent = ensureAgent(file, agentKey);
    const allowlistEntries = Array.isArray(agent.allowlist) ? agent.allowlist : [];
    return { nodeId, source, targetLabel, baseHash, file, agentKey, agent, allowlistEntries };
}
async function runAllowlistMutation(pattern, opts, mutate) {
    try {
        const trimmedPattern = requireTrimmedNonEmpty(pattern, "Pattern required.");
        const context = await loadWritableAllowlistAgent(opts);
        const shouldSave = await mutate({ ...context, trimmedPattern });
        if (!shouldSave) {
            return;
        }
        await saveSnapshotTargeted({
            opts,
            source: context.source,
            nodeId: context.nodeId,
            file: context.file,
            baseHash: context.baseHash,
            targetLabel: context.targetLabel,
        });
    }
    catch (err) {
        runtime_js_1.defaultRuntime.error(formatCliError(err));
        runtime_js_1.defaultRuntime.exit(1);
    }
}
function registerAllowlistMutationCommand(params) {
    const command = params.allowlist
        .command(`${params.name} <pattern>`)
        .description(params.description)
        .option("--node <node>", "Target node id/name/IP")
        .option("--gateway", "Force gateway approvals", false)
        .option("--agent <id>", 'Agent id (defaults to "*")')
        .action(async (pattern, opts) => {
        await runAllowlistMutation(pattern, opts, params.mutate);
    });
    (0, rpc_js_1.nodesCallOpts)(command);
    return command;
}
function registerExecApprovalsCli(program) {
    const formatExample = (cmd, desc) => `  ${theme_js_1.theme.command(cmd)}\n    ${theme_js_1.theme.muted(desc)}`;
    const approvals = program
        .command("approvals")
        .alias("exec-approvals")
        .description("Manage exec approvals (gateway or node host)")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/approvals", "docs.openclaw.ai/cli/approvals")}\n`);
    const getCmd = approvals
        .command("get")
        .description("Fetch exec approvals snapshot")
        .option("--node <node>", "Target node id/name/IP")
        .option("--gateway", "Force gateway approvals", false)
        .action(async (opts) => {
        try {
            const { snapshot, nodeId, source } = await loadSnapshotTarget(opts);
            const configLoad = await loadConfigForApprovalsTarget({ opts, source });
            const effectivePolicy = buildEffectivePolicyReport({
                configLoad,
                source,
                approvals: snapshot.file,
                hostPath: snapshot.path,
            });
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson({ ...snapshot, effectivePolicy }, 0);
                return;
            }
            const muted = (text) => ((0, theme_js_1.isRich)() ? theme_js_1.theme.muted(text) : text);
            if (source === "local") {
                runtime_js_1.defaultRuntime.log(muted("Showing local approvals."));
                runtime_js_1.defaultRuntime.log("");
            }
            const targetLabel = source === "local" ? "local" : nodeId ? `node:${nodeId}` : "gateway";
            renderApprovalsSnapshot(snapshot, targetLabel);
            renderEffectivePolicy({ report: effectivePolicy });
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error(formatCliError(err));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
    (0, rpc_js_1.nodesCallOpts)(getCmd, { timeoutMs: APPROVALS_GET_DEFAULT_TIMEOUT_MS });
    const setCmd = approvals
        .command("set")
        .description("Replace exec approvals with a JSON file")
        .option("--node <node>", "Target node id/name/IP")
        .option("--gateway", "Force gateway approvals", false)
        .option("--file <path>", "Path to JSON file to upload")
        .option("--stdin", "Read JSON from stdin", false)
        .action(async (opts) => {
        try {
            if (!opts.file && !opts.stdin) {
                exitWithError("Provide --file or --stdin.");
            }
            if (opts.file && opts.stdin) {
                exitWithError("Use either --file or --stdin (not both).");
            }
            const { source, nodeId, targetLabel, baseHash } = await loadWritableSnapshotTarget(opts);
            const raw = opts.stdin ? await readStdin() : await promises_1.default.readFile(String(opts.file), "utf8");
            let file;
            try {
                file = json5_1.default.parse(raw);
            }
            catch (err) {
                exitWithError(`Failed to parse approvals JSON: ${String(err)}`);
            }
            file.version = 1;
            await saveSnapshotTargeted({ opts, source, nodeId, file, baseHash, targetLabel });
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error(formatCliError(err));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
    (0, rpc_js_1.nodesCallOpts)(setCmd);
    const allowlist = approvals
        .command("allowlist")
        .description("Edit the per-agent allowlist")
        .addHelpText("after", () => `\n${theme_js_1.theme.heading("Examples:")}\n${formatExample('openclaw approvals allowlist add "~/Projects/**/bin/rg"', "Allowlist a local binary pattern for the main agent.")}\n${formatExample('openclaw approvals allowlist add --agent main --node <id|name|ip> "/usr/bin/uptime"', "Allowlist on a specific node/agent.")}\n${formatExample('openclaw approvals allowlist add --agent "*" "/usr/bin/uname"', "Allowlist for all agents (wildcard).")}\n${formatExample('openclaw approvals allowlist remove "~/Projects/**/bin/rg"', "Remove an allowlist pattern.")}\n\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/approvals", "docs.openclaw.ai/cli/approvals")}\n`);
    registerAllowlistMutationCommand({
        allowlist,
        name: "add",
        description: "Add a glob pattern to an allowlist",
        mutate: ({ trimmedPattern, file, agent, agentKey, allowlistEntries }) => {
            if (allowlistEntries.some((entry) => normalizeAllowlistEntry(entry) === trimmedPattern)) {
                runtime_js_1.defaultRuntime.log("Already allowlisted.");
                return false;
            }
            allowlistEntries.push({ pattern: trimmedPattern, lastUsedAt: Date.now() });
            agent.allowlist = allowlistEntries;
            file.agents = { ...file.agents, [agentKey]: agent };
            return true;
        },
    });
    registerAllowlistMutationCommand({
        allowlist,
        name: "remove",
        description: "Remove a glob pattern from an allowlist",
        mutate: ({ trimmedPattern, file, agent, agentKey, allowlistEntries }) => {
            const nextEntries = allowlistEntries.filter((entry) => normalizeAllowlistEntry(entry) !== trimmedPattern);
            if (nextEntries.length === allowlistEntries.length) {
                runtime_js_1.defaultRuntime.log("Pattern not found.");
                return false;
            }
            if (nextEntries.length === 0) {
                delete agent.allowlist;
            }
            else {
                agent.allowlist = nextEntries;
            }
            if (isEmptyAgent(agent)) {
                const agents = { ...file.agents };
                delete agents[agentKey];
                file.agents = Object.keys(agents).length > 0 ? agents : undefined;
            }
            else {
                file.agents = { ...file.agents, [agentKey]: agent };
            }
            return true;
        },
    });
}
