"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerExecPolicyCli = registerExecPolicyCli;
const node_crypto_1 = __importDefault(require("node:crypto"));
const config_js_1 = require("../config/config.js");
const exec_approval_command_display_js_1 = require("../infra/exec-approval-command-display.js");
const exec_approvals_effective_js_1 = require("../infra/exec-approvals-effective.js");
const exec_approvals_js_1 = require("../infra/exec-approvals.js");
const runtime_js_1 = require("../runtime.js");
const links_js_1 = require("../terminal/links.js");
const safe_text_js_1 = require("../terminal/safe-text.js");
const table_js_1 = require("../terminal/table.js");
const theme_js_1 = require("../terminal/theme.js");
const EXEC_POLICY_PRESETS = {
    yolo: {
        host: "gateway",
        security: "full",
        ask: "off",
        askFallback: "full",
    },
    cautious: {
        host: "gateway",
        security: "allowlist",
        ask: "on-miss",
        askFallback: "deny",
    },
    "deny-all": {
        host: "gateway",
        security: "deny",
        ask: "off",
        askFallback: "deny",
    },
};
class ExecPolicyCliError extends Error {
    constructor(message) {
        super(message);
        this.name = "ExecPolicyCliError";
    }
}
function failExecPolicy(message) {
    throw new ExecPolicyCliError(message);
}
function formatExecPolicyError(err) {
    return sanitizeExecPolicyMessage(err instanceof Error ? err.message : String(err));
}
async function runExecPolicyAction(action) {
    try {
        await action();
    }
    catch (err) {
        runtime_js_1.defaultRuntime.error(formatExecPolicyError(err));
        runtime_js_1.defaultRuntime.exit(1);
    }
}
function sanitizeExecPolicyTableCell(value) {
    return (0, exec_approval_command_display_js_1.sanitizeExecApprovalDisplayText)((0, safe_text_js_1.sanitizeTerminalText)(value));
}
function sanitizeExecPolicyMessage(value) {
    return (0, safe_text_js_1.sanitizeTerminalText)(String(value));
}
function hashExecApprovalsFile(file) {
    const raw = `${JSON.stringify(file, null, 2)}\n`;
    return node_crypto_1.default.createHash("sha256").update(raw).digest("hex");
}
function resolveExecPolicyInput(params) {
    const resolved = {};
    if (params.host !== undefined) {
        const host = (0, exec_approvals_js_1.normalizeExecTarget)(params.host);
        if (!host) {
            failExecPolicy(`Invalid exec host: ${sanitizeExecPolicyMessage(params.host)}`);
        }
        resolved.host = host;
    }
    if (params.security !== undefined) {
        const security = (0, exec_approvals_js_1.normalizeExecSecurity)(params.security);
        if (!security) {
            failExecPolicy(`Invalid exec security: ${sanitizeExecPolicyMessage(params.security)}`);
        }
        resolved.security = security;
    }
    if (params.ask !== undefined) {
        const ask = (0, exec_approvals_js_1.normalizeExecAsk)(params.ask);
        if (!ask) {
            failExecPolicy(`Invalid exec ask mode: ${sanitizeExecPolicyMessage(params.ask)}`);
        }
        resolved.ask = ask;
    }
    if (params.askFallback !== undefined) {
        const askFallback = (0, exec_approvals_js_1.normalizeExecSecurity)(params.askFallback);
        if (!askFallback) {
            failExecPolicy(`Invalid exec askFallback: ${sanitizeExecPolicyMessage(params.askFallback)}`);
        }
        resolved.askFallback = askFallback;
    }
    return resolved;
}
function applyConfigExecPolicy(draft, policy) {
    var _a;
    const root = draft;
    root.tools ?? (root.tools = {});
    (_a = root.tools).exec ?? (_a.exec = {});
    if (policy.host !== undefined) {
        root.tools.exec.host = policy.host;
    }
    if (policy.security !== undefined) {
        root.tools.exec.security = policy.security;
    }
    if (policy.ask !== undefined) {
        root.tools.exec.ask = policy.ask;
    }
}
function applyApprovalsDefaults(file, policy) {
    const next = structuredClone(file ?? { version: 1 });
    next.version = 1;
    next.defaults ?? (next.defaults = {});
    if (policy.security !== undefined) {
        next.defaults.security = policy.security;
    }
    if (policy.ask !== undefined) {
        next.defaults.ask = policy.ask;
    }
    if (policy.askFallback !== undefined) {
        next.defaults.askFallback = policy.askFallback;
    }
    return next;
}
function buildNextExecPolicyConfig(config, policy) {
    const draft = structuredClone(config);
    applyConfigExecPolicy(draft, policy);
    return draft;
}
async function buildLocalExecPolicyShowPayload() {
    const configSnapshot = await (0, config_js_1.readConfigFileSnapshot)();
    const approvalsSnapshot = (0, exec_approvals_js_1.readExecApprovalsSnapshot)();
    const scopes = (0, exec_approvals_effective_js_1.collectExecPolicyScopeSnapshots)({
        cfg: configSnapshot.config ?? {},
        approvals: approvalsSnapshot.file,
        hostPath: approvalsSnapshot.path,
    }).map(buildExecPolicyShowScope);
    const hasNodeRuntimeScope = scopes.some((scope) => scope.runtimeApprovalsSource === "node-runtime");
    return {
        configPath: configSnapshot.path,
        approvalsPath: approvalsSnapshot.path,
        approvalsExists: approvalsSnapshot.exists,
        effectivePolicy: {
            note: hasNodeRuntimeScope
                ? "Scopes requesting host=node are node-managed at runtime. Local approvals are shown only for local/gateway scopes."
                : "Effective exec policy is the host approvals file intersected with requested tools.exec policy.",
            scopes,
        },
    };
}
function buildExecPolicyShowScope(snapshot) {
    const { allowedDecisions: _allowedDecisions, ...baseScope } = snapshot;
    if (snapshot.host.requested !== "node") {
        return {
            ...baseScope,
            runtimeApprovalsSource: "local-file",
        };
    }
    return {
        ...baseScope,
        runtimeApprovalsSource: "node-runtime",
        security: {
            requested: snapshot.security.requested,
            requestedSource: snapshot.security.requestedSource,
            host: "unknown",
            hostSource: "node runtime approvals",
            effective: "unknown",
            note: "runtime policy resolved by node approvals",
        },
        ask: {
            requested: snapshot.ask.requested,
            requestedSource: snapshot.ask.requestedSource,
            host: "unknown",
            hostSource: "node runtime approvals",
            effective: "unknown",
            note: "runtime policy resolved by node approvals",
        },
        askFallback: {
            effective: "unknown",
            source: "node runtime approvals",
        },
    };
}
function renderExecPolicyShow(payload) {
    const rich = (0, theme_js_1.isRich)();
    const heading = (text) => (rich ? theme_js_1.theme.heading(text) : text);
    const muted = (text) => (rich ? theme_js_1.theme.muted(text) : text);
    runtime_js_1.defaultRuntime.log(heading("Exec Policy"));
    runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
        width: (0, table_js_1.getTerminalTableWidth)(),
        columns: [
            { key: "Field", header: "Field", minWidth: 14 },
            { key: "Value", header: "Value", minWidth: 24, flex: true },
        ],
        rows: [
            { Field: "Config", Value: sanitizeExecPolicyTableCell(payload.configPath) },
            { Field: "Approvals", Value: sanitizeExecPolicyTableCell(payload.approvalsPath) },
            {
                Field: "Approvals File",
                Value: sanitizeExecPolicyTableCell(payload.approvalsExists ? "present" : "missing"),
            },
        ],
    }).trimEnd());
    runtime_js_1.defaultRuntime.log("");
    runtime_js_1.defaultRuntime.log(heading("Effective Policy"));
    runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
        width: (0, table_js_1.getTerminalTableWidth)(),
        columns: [
            { key: "Scope", header: "Scope", minWidth: 12 },
            { key: "Requested", header: "Requested", minWidth: 24, flex: true },
            { key: "Host", header: "Host", minWidth: 24, flex: true },
            { key: "Effective", header: "Effective", minWidth: 16 },
        ],
        rows: payload.effectivePolicy.scopes.map((scope) => ({
            Scope: sanitizeExecPolicyTableCell(scope.scopeLabel),
            Requested: sanitizeExecPolicyTableCell(`host=${scope.host.requested} (${scope.host.requestedSource})\n` +
                `security=${scope.security.requested} (${scope.security.requestedSource})\n` +
                `ask=${scope.ask.requested} (${scope.ask.requestedSource})`),
            Host: sanitizeExecPolicyTableCell(`security=${scope.security.host} (${scope.security.hostSource})\n` +
                `ask=${scope.ask.host} (${scope.ask.hostSource})\n` +
                `askFallback=${scope.askFallback.effective} (${scope.askFallback.source})`),
            Effective: sanitizeExecPolicyTableCell(`security=${scope.security.effective}\nask=${scope.ask.effective}`),
        })),
    }).trimEnd());
    runtime_js_1.defaultRuntime.log("");
    runtime_js_1.defaultRuntime.log(muted(payload.effectivePolicy.note));
}
async function applyLocalExecPolicy(policy) {
    const configSnapshot = await (0, config_js_1.readConfigFileSnapshot)();
    const nextConfig = buildNextExecPolicyConfig(configSnapshot.config ?? {}, policy);
    if (nextConfig.tools?.exec?.host === "node") {
        failExecPolicy("Local exec-policy cannot synchronize host=node. Node approvals are fetched from the node at runtime.");
    }
    const approvalsSnapshot = (0, exec_approvals_js_1.readExecApprovalsSnapshot)();
    const nextApprovals = applyApprovalsDefaults(approvalsSnapshot.file, policy);
    const writtenApprovalsHash = hashExecApprovalsFile(nextApprovals);
    (0, exec_approvals_js_1.saveExecApprovals)(nextApprovals);
    try {
        await (0, config_js_1.replaceConfigFile)({
            baseHash: configSnapshot.hash,
            nextConfig,
        });
    }
    catch (err) {
        const currentApprovalsSnapshot = (0, exec_approvals_js_1.readExecApprovalsSnapshot)();
        if (currentApprovalsSnapshot.hash !== writtenApprovalsHash) {
            throw err;
        }
        (0, exec_approvals_js_1.restoreExecApprovalsSnapshot)(approvalsSnapshot);
        throw err;
    }
    return await buildLocalExecPolicyShowPayload();
}
function registerExecPolicyCli(program) {
    const execPolicy = program
        .command("exec-policy")
        .description("Show or synchronize requested exec policy with host approvals")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/cli/approvals", "docs.openclaw.ai/cli/approvals")}\n`);
    execPolicy
        .command("show")
        .description("Show the local config policy, host approvals, and effective merge")
        .option("--json", "Output as JSON", false)
        .action(async (opts) => {
        await runExecPolicyAction(async () => {
            const payload = await buildLocalExecPolicyShowPayload();
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson(payload, 0);
                return;
            }
            renderExecPolicyShow(payload);
        });
    });
    execPolicy
        .command("preset <name>")
        .description('Apply a synchronized preset: "yolo", "cautious", or "deny-all"')
        .option("--json", "Output as JSON", false)
        .action(async (name, opts) => {
        await runExecPolicyAction(async () => {
            if (!Object.hasOwn(EXEC_POLICY_PRESETS, name)) {
                failExecPolicy(`Unknown exec-policy preset: ${sanitizeExecPolicyMessage(name)}`);
            }
            const preset = EXEC_POLICY_PRESETS[name];
            const payload = await applyLocalExecPolicy(preset);
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson({ preset: name, ...payload }, 0);
                return;
            }
            runtime_js_1.defaultRuntime.log(`Applied exec-policy preset: ${sanitizeExecPolicyMessage(name)}`);
            runtime_js_1.defaultRuntime.log("");
            renderExecPolicyShow(payload);
        });
    });
    execPolicy
        .command("set")
        .description("Synchronize local config and host approvals using explicit values")
        .option("--host <host>", "Exec host target: auto|sandbox|gateway|node")
        .option("--security <mode>", "Exec security: deny|allowlist|full")
        .option("--ask <mode>", "Exec ask mode: off|on-miss|always")
        .option("--ask-fallback <mode>", "Host approvals fallback: deny|allowlist|full")
        .option("--json", "Output as JSON", false)
        .action(async (opts) => {
        await runExecPolicyAction(async () => {
            const policy = resolveExecPolicyInput(opts);
            if (Object.keys(policy).length === 0) {
                failExecPolicy("Provide at least one of --host, --security, --ask, or --ask-fallback.");
            }
            const payload = await applyLocalExecPolicy(policy);
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson({ applied: policy, ...payload }, 0);
                return;
            }
            runtime_js_1.defaultRuntime.log("Synchronized local exec policy.");
            runtime_js_1.defaultRuntime.log("");
            renderExecPolicyShow(payload);
        });
    });
}
