"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerSecretsCli = registerSecretsCli;
const node_fs_1 = __importDefault(require("node:fs"));
const prompts_1 = require("@clack/prompts");
const globals_js_1 = require("../globals.js");
const runtime_js_1 = require("../runtime.js");
const apply_js_1 = require("../secrets/apply.js");
const audit_js_1 = require("../secrets/audit.js");
const configure_js_1 = require("../secrets/configure.js");
const plan_js_1 = require("../secrets/plan.js");
const links_js_1 = require("../terminal/links.js");
const theme_js_1 = require("../terminal/theme.js");
const gateway_rpc_js_1 = require("./gateway-rpc.js");
function readPlanFile(pathname) {
    const raw = node_fs_1.default.readFileSync(pathname, "utf8");
    const parsed = JSON.parse(raw);
    if (!(0, plan_js_1.isSecretsApplyPlan)(parsed)) {
        throw new Error(`Invalid secrets plan file: ${pathname}`);
    }
    return parsed;
}
function registerSecretsCli(program) {
    const secrets = program
        .command("secrets")
        .description("Secrets runtime controls")
        .addHelpText("after", () => `\n${theme_js_1.theme.muted("Docs:")} ${(0, links_js_1.formatDocsLink)("/gateway/security", "docs.openclaw.ai/gateway/security")}\n`);
    (0, gateway_rpc_js_1.addGatewayClientOptions)(secrets
        .command("reload")
        .description("Re-resolve secret references and atomically swap runtime snapshot")
        .option("--json", "Output JSON", false)).action(async (opts) => {
        try {
            const result = await (0, gateway_rpc_js_1.callGatewayFromCli)("secrets.reload", opts, undefined, {
                expectFinal: false,
            });
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson(result);
                return;
            }
            const warningCount = Number(result?.warningCount ?? 0);
            if (Number.isFinite(warningCount) && warningCount > 0) {
                runtime_js_1.defaultRuntime.log(`Secrets reloaded with ${warningCount} warning(s).`);
                return;
            }
            runtime_js_1.defaultRuntime.log("Secrets reloaded.");
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error((0, globals_js_1.danger)(String(err)));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
    secrets
        .command("audit")
        .description("Audit plaintext secrets, unresolved refs, and precedence drift")
        .option("--check", "Exit non-zero when findings are present", false)
        .option("--allow-exec", "Allow exec SecretRef resolution during audit (may execute provider commands)", false)
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        try {
            const report = await (0, audit_js_1.runSecretsAudit)({
                allowExec: Boolean(opts.allowExec),
            });
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson(report);
            }
            else {
                runtime_js_1.defaultRuntime.log(`Secrets audit: ${report.status}. plaintext=${report.summary.plaintextCount}, unresolved=${report.summary.unresolvedRefCount}, shadowed=${report.summary.shadowedRefCount}, legacy=${report.summary.legacyResidueCount}.`);
                if (report.findings.length > 0) {
                    for (const finding of report.findings.slice(0, 20)) {
                        runtime_js_1.defaultRuntime.log(`- [${finding.code}] ${finding.file}:${finding.jsonPath} ${finding.message}`);
                    }
                    if (report.findings.length > 20) {
                        runtime_js_1.defaultRuntime.log(`... ${report.findings.length - 20} more finding(s).`);
                    }
                }
                if (report.resolution.skippedExecRefs > 0) {
                    runtime_js_1.defaultRuntime.log(`Audit note: skipped ${report.resolution.skippedExecRefs} exec SecretRef resolvability check(s). Re-run with --allow-exec to execute exec providers during audit.`);
                }
            }
            const exitCode = (0, audit_js_1.resolveSecretsAuditExitCode)(report, Boolean(opts.check));
            if (exitCode !== 0) {
                runtime_js_1.defaultRuntime.exit(exitCode);
            }
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error((0, globals_js_1.danger)(String(err)));
            runtime_js_1.defaultRuntime.exit(2);
        }
    });
    secrets
        .command("configure")
        .description("Interactive secrets helper (provider setup + SecretRef mapping + preflight)")
        .option("--apply", "Apply changes immediately after preflight", false)
        .option("--yes", "Skip apply confirmation prompt", false)
        .option("--providers-only", "Configure secrets.providers only, skip credential mapping", false)
        .option("--skip-provider-setup", "Skip provider setup and only map credential fields to existing providers", false)
        .option("--agent <id>", "Agent id for auth-profiles targets (default: configured default agent)")
        .option("--allow-exec", "Allow exec SecretRef preflight checks (may execute provider commands)", false)
        .option("--plan-out <path>", "Write generated plan JSON to a file")
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        try {
            const configured = await (0, configure_js_1.runSecretsConfigureInteractive)({
                providersOnly: Boolean(opts.providersOnly),
                skipProviderSetup: Boolean(opts.skipProviderSetup),
                agentId: typeof opts.agent === "string" ? opts.agent : undefined,
                allowExecInPreflight: Boolean(opts.allowExec),
            });
            if (opts.planOut) {
                node_fs_1.default.writeFileSync(opts.planOut, `${JSON.stringify(configured.plan, null, 2)}\n`, "utf8");
            }
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson({
                    plan: configured.plan,
                    preflight: configured.preflight,
                });
            }
            else {
                runtime_js_1.defaultRuntime.log(`Preflight: changed=${configured.preflight.changed}, files=${configured.preflight.changedFiles.length}, warnings=${configured.preflight.warningCount}.`);
                if (configured.preflight.warningCount > 0) {
                    for (const warning of configured.preflight.warnings) {
                        runtime_js_1.defaultRuntime.log(`- warning: ${warning}`);
                    }
                }
                if (!configured.preflight.checks.resolvabilityComplete &&
                    configured.preflight.skippedExecRefs > 0) {
                    runtime_js_1.defaultRuntime.log(`Preflight note: skipped ${configured.preflight.skippedExecRefs} exec SecretRef resolvability check(s). Re-run with --allow-exec to execute exec providers during preflight.`);
                }
                const providerUpserts = Object.keys(configured.plan.providerUpserts ?? {}).length;
                const providerDeletes = configured.plan.providerDeletes?.length ?? 0;
                runtime_js_1.defaultRuntime.log(`Plan: targets=${configured.plan.targets.length}, providerUpserts=${providerUpserts}, providerDeletes=${providerDeletes}.`);
                if (opts.planOut) {
                    runtime_js_1.defaultRuntime.log(`Plan written to ${opts.planOut}`);
                }
            }
            let shouldApply = Boolean(opts.apply);
            if (!shouldApply && !opts.json) {
                const approved = await (0, prompts_1.confirm)({
                    message: "Apply this plan now?",
                    initialValue: true,
                });
                if (typeof approved === "boolean") {
                    shouldApply = approved;
                }
            }
            if (shouldApply) {
                const needsIrreversiblePrompt = Boolean(opts.apply);
                if (needsIrreversiblePrompt && !opts.yes && !opts.json) {
                    const confirmed = await (0, prompts_1.confirm)({
                        message: "This migration is one-way for migrated plaintext values. Continue with apply?",
                        initialValue: true,
                    });
                    if (confirmed !== true) {
                        runtime_js_1.defaultRuntime.log("Apply cancelled.");
                        return;
                    }
                }
                const result = await (0, apply_js_1.runSecretsApply)({
                    plan: configured.plan,
                    write: true,
                    allowExec: Boolean(opts.allowExec),
                });
                if (opts.json) {
                    runtime_js_1.defaultRuntime.writeJson(result);
                    return;
                }
                runtime_js_1.defaultRuntime.log(result.changed
                    ? `Secrets applied. Updated ${result.changedFiles.length} file(s).`
                    : "Secrets apply: no changes.");
            }
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error((0, globals_js_1.danger)(String(err)));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
    secrets
        .command("apply")
        .description("Apply a previously generated secrets plan")
        .requiredOption("--from <path>", "Path to plan JSON")
        .option("--dry-run", "Validate/preflight only", false)
        .option("--allow-exec", "Allow exec SecretRef checks (may execute provider commands)", false)
        .option("--json", "Output JSON", false)
        .action(async (opts) => {
        try {
            const plan = readPlanFile(opts.from);
            const result = await (0, apply_js_1.runSecretsApply)({
                plan,
                write: !opts.dryRun,
                allowExec: Boolean(opts.allowExec),
            });
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson(result);
                return;
            }
            if (opts.dryRun) {
                runtime_js_1.defaultRuntime.log(result.changed
                    ? `Secrets apply dry run: ${result.changedFiles.length} file(s) would change.`
                    : "Secrets apply dry run: no changes.");
                if (!result.checks.resolvabilityComplete && result.skippedExecRefs > 0) {
                    runtime_js_1.defaultRuntime.log(`Secrets apply dry-run note: skipped ${result.skippedExecRefs} exec SecretRef resolvability check(s). Re-run with --allow-exec to execute exec providers during dry-run.`);
                }
                return;
            }
            runtime_js_1.defaultRuntime.log(result.changed
                ? `Secrets applied. Updated ${result.changedFiles.length} file(s).`
                : "Secrets apply: no changes.");
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error((0, globals_js_1.danger)(String(err)));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
}
