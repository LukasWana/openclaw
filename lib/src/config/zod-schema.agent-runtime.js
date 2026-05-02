"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ToolsSchema = exports.AgentEntrySchema = exports.AgentEmbeddedHarnessSchema = exports.AgentModelSchema = exports.MemorySearchSchema = exports.AgentToolsSchema = exports.AgentSandboxSchema = exports.SandboxSshSchema = exports.ElevatedAllowFromSchema = exports.ToolPolicyWithProfileSchema = exports.ToolProfileSchema = exports.ToolsWebSchema = exports.ToolsWebXSearchSchema = exports.ToolsWebFetchSchema = exports.ToolsWebSearchSchema = exports.ToolPolicySchema = exports.AgentSkillsLimitsSchema = exports.AgentContextLimitsSchema = exports.SandboxPruneSchema = exports.SandboxBrowserSchema = exports.SandboxDockerSchema = exports.HeartbeatSchema = void 0;
const zod_1 = require("zod");
const network_mode_js_1 = require("../agents/sandbox/network-mode.js");
const parse_duration_js_1 = require("../cli/parse-duration.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const zod_schema_agent_model_js_1 = require("./zod-schema.agent-model.js");
Object.defineProperty(exports, "AgentModelSchema", { enumerable: true, get: function () { return zod_schema_agent_model_js_1.AgentModelSchema; } });
const zod_schema_core_js_1 = require("./zod-schema.core.js");
const zod_schema_sensitive_js_1 = require("./zod-schema.sensitive.js");
exports.HeartbeatSchema = zod_1.z
    .object({
    every: zod_1.z.string().optional(),
    activeHours: zod_1.z
        .object({
        start: zod_1.z.string().optional(),
        end: zod_1.z.string().optional(),
        timezone: zod_1.z.string().optional(),
    })
        .strict()
        .optional(),
    model: zod_1.z.string().optional(),
    session: zod_1.z.string().optional(),
    includeReasoning: zod_1.z.boolean().optional(),
    target: zod_1.z.string().optional(),
    directPolicy: zod_1.z.union([zod_1.z.literal("allow"), zod_1.z.literal("block")]).optional(),
    to: zod_1.z.string().optional(),
    accountId: zod_1.z.string().optional(),
    prompt: zod_1.z.string().optional(),
    includeSystemPromptSection: zod_1.z.boolean().optional(),
    ackMaxChars: zod_1.z.number().int().nonnegative().optional(),
    suppressToolErrorWarnings: zod_1.z.boolean().optional(),
    timeoutSeconds: zod_1.z.number().int().positive().optional(),
    lightContext: zod_1.z.boolean().optional(),
    isolatedSession: zod_1.z.boolean().optional(),
})
    .strict()
    .superRefine((val, ctx) => {
    if (!val.every) {
        return;
    }
    try {
        (0, parse_duration_js_1.parseDurationMs)(val.every, { defaultUnit: "m" });
    }
    catch {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["every"],
            message: "invalid duration (use ms, s, m, h)",
        });
    }
    const active = val.activeHours;
    if (!active) {
        return;
    }
    const timePattern = /^([01]\d|2[0-3]|24):([0-5]\d)$/;
    const validateTime = (raw, opts, path) => {
        if (!raw) {
            return;
        }
        if (!timePattern.test(raw)) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["activeHours", path],
                message: 'invalid time (use "HH:MM" 24h format)',
            });
            return;
        }
        const [hourStr, minuteStr] = raw.split(":");
        const hour = Number(hourStr);
        const minute = Number(minuteStr);
        if (hour === 24 && minute !== 0) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["activeHours", path],
                message: "invalid time (24:00 is the only allowed 24:xx value)",
            });
            return;
        }
        if (hour === 24 && !opts.allow24) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["activeHours", path],
                message: "invalid time (start cannot be 24:00)",
            });
        }
    };
    validateTime(active.start, { allow24: false }, "start");
    validateTime(active.end, { allow24: true }, "end");
})
    .optional();
exports.SandboxDockerSchema = zod_1.z
    .object({
    image: zod_1.z.string().optional(),
    containerPrefix: zod_1.z.string().optional(),
    workdir: zod_1.z.string().optional(),
    readOnlyRoot: zod_1.z.boolean().optional(),
    tmpfs: zod_1.z.array(zod_1.z.string()).optional(),
    network: zod_1.z.string().optional(),
    user: zod_1.z.string().optional(),
    capDrop: zod_1.z.array(zod_1.z.string()).optional(),
    env: zod_1.z.record(zod_1.z.string(), zod_1.z.string()).optional(),
    setupCommand: zod_1.z
        .union([zod_1.z.string(), zod_1.z.array(zod_1.z.string())])
        .transform((value) => (Array.isArray(value) ? value.join("\n") : value))
        .optional(),
    pidsLimit: zod_1.z.number().int().positive().optional(),
    memory: zod_1.z.union([zod_1.z.string(), zod_1.z.number()]).optional(),
    memorySwap: zod_1.z.union([zod_1.z.string(), zod_1.z.number()]).optional(),
    cpus: zod_1.z.number().positive().optional(),
    ulimits: zod_1.z
        .record(zod_1.z.string(), zod_1.z.union([
        zod_1.z.string(),
        zod_1.z.number(),
        zod_1.z
            .object({
            soft: zod_1.z.number().int().nonnegative().optional(),
            hard: zod_1.z.number().int().nonnegative().optional(),
        })
            .strict(),
    ]))
        .optional(),
    seccompProfile: zod_1.z.string().optional(),
    apparmorProfile: zod_1.z.string().optional(),
    dns: zod_1.z.array(zod_1.z.string()).optional(),
    extraHosts: zod_1.z.array(zod_1.z.string()).optional(),
    binds: zod_1.z.array(zod_1.z.string()).optional(),
    dangerouslyAllowReservedContainerTargets: zod_1.z.boolean().optional(),
    dangerouslyAllowExternalBindSources: zod_1.z.boolean().optional(),
    dangerouslyAllowContainerNamespaceJoin: zod_1.z.boolean().optional(),
})
    .strict()
    .superRefine((data, ctx) => {
    if (data.binds) {
        for (let i = 0; i < data.binds.length; i += 1) {
            const bind = (0, string_coerce_js_1.normalizeOptionalString)(data.binds[i]) ?? "";
            if (!bind) {
                ctx.addIssue({
                    code: zod_1.z.ZodIssueCode.custom,
                    path: ["binds", i],
                    message: "Sandbox security: bind mount entry must be a non-empty string.",
                });
                continue;
            }
            const firstColon = bind.indexOf(":");
            const source = (firstColon <= 0 ? bind : bind.slice(0, firstColon)).trim();
            if (!source.startsWith("/")) {
                ctx.addIssue({
                    code: zod_1.z.ZodIssueCode.custom,
                    path: ["binds", i],
                    message: `Sandbox security: bind mount "${bind}" uses a non-absolute source path "${source}". ` +
                        "Only absolute POSIX paths are supported for sandbox binds.",
                });
            }
        }
    }
    const blockedNetworkReason = (0, network_mode_js_1.getBlockedNetworkModeReason)({
        network: data.network,
        allowContainerNamespaceJoin: data.dangerouslyAllowContainerNamespaceJoin === true,
    });
    if (blockedNetworkReason === "host") {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["network"],
            message: 'Sandbox security: network mode "host" is blocked. Use "bridge" or "none" instead.',
        });
    }
    if (blockedNetworkReason === "container_namespace_join") {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["network"],
            message: 'Sandbox security: network mode "container:*" is blocked by default. ' +
                "Use a custom bridge network, or set dangerouslyAllowContainerNamespaceJoin=true only when you fully trust this runtime.",
        });
    }
    if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(data.seccompProfile ?? "") === "unconfined") {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["seccompProfile"],
            message: 'Sandbox security: seccomp profile "unconfined" is blocked. ' +
                "Use a custom seccomp profile file or omit this setting.",
        });
    }
    if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(data.apparmorProfile ?? "") === "unconfined") {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["apparmorProfile"],
            message: 'Sandbox security: apparmor profile "unconfined" is blocked. ' +
                "Use a named AppArmor profile or omit this setting.",
        });
    }
})
    .optional();
exports.SandboxBrowserSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    image: zod_1.z.string().optional(),
    containerPrefix: zod_1.z.string().optional(),
    network: zod_1.z.string().optional(),
    cdpPort: zod_1.z.number().int().positive().optional(),
    cdpSourceRange: zod_1.z.string().optional(),
    vncPort: zod_1.z.number().int().positive().optional(),
    noVncPort: zod_1.z.number().int().positive().optional(),
    headless: zod_1.z.boolean().optional(),
    enableNoVnc: zod_1.z.boolean().optional(),
    allowHostControl: zod_1.z.boolean().optional(),
    autoStart: zod_1.z.boolean().optional(),
    autoStartTimeoutMs: zod_1.z.number().int().positive().optional(),
    binds: zod_1.z.array(zod_1.z.string()).optional(),
})
    .superRefine((data, ctx) => {
    if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(data.network ?? "") === "host") {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["network"],
            message: 'Sandbox security: browser network mode "host" is blocked. Use "bridge" or a custom bridge network instead.',
        });
    }
})
    .strict()
    .optional();
exports.SandboxPruneSchema = zod_1.z
    .object({
    idleHours: zod_1.z.number().int().nonnegative().optional(),
    maxAgeDays: zod_1.z.number().int().nonnegative().optional(),
})
    .strict()
    .optional();
exports.AgentContextLimitsSchema = zod_1.z
    .object({
    memoryGetMaxChars: zod_1.z.number().int().min(1).max(250000).optional(),
    memoryGetDefaultLines: zod_1.z.number().int().min(1).max(5000).optional(),
    toolResultMaxChars: zod_1.z.number().int().min(1).max(250000).optional(),
    postCompactionMaxChars: zod_1.z.number().int().min(1).max(50000).optional(),
})
    .strict()
    .optional();
exports.AgentSkillsLimitsSchema = zod_1.z
    .object({
    maxSkillsPromptChars: zod_1.z.number().int().min(0).optional(),
})
    .strict()
    .optional();
const ToolPolicyBaseSchema = zod_1.z
    .object({
    allow: zod_1.z.array(zod_1.z.string()).optional(),
    alsoAllow: zod_1.z.array(zod_1.z.string()).optional(),
    deny: zod_1.z.array(zod_1.z.string()).optional(),
})
    .strict();
exports.ToolPolicySchema = ToolPolicyBaseSchema.superRefine((value, ctx) => {
    if (value.allow && value.allow.length > 0 && value.alsoAllow && value.alsoAllow.length > 0) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message: "tools policy cannot set both allow and alsoAllow in the same scope (merge alsoAllow into allow, or remove allow and use profile + alsoAllow)",
        });
    }
}).optional();
const TrimmedOptionalConfigStringSchema = zod_1.z.preprocess((value) => {
    if (typeof value !== "string") {
        return value;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}, zod_1.z.string().optional());
const CodexAllowedDomainsSchema = zod_1.z
    .array(zod_1.z.string())
    .transform((values) => {
    const deduped = [
        ...new Set(values.map((value) => value.trim()).filter((value) => value.length > 0)),
    ];
    return deduped.length > 0 ? deduped : undefined;
})
    .optional();
const CodexUserLocationSchema = zod_1.z
    .object({
    country: TrimmedOptionalConfigStringSchema,
    region: TrimmedOptionalConfigStringSchema,
    city: TrimmedOptionalConfigStringSchema,
    timezone: TrimmedOptionalConfigStringSchema,
})
    .strict()
    .transform((value) => {
    return value.country || value.region || value.city || value.timezone ? value : undefined;
})
    .optional();
exports.ToolsWebSearchSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    provider: zod_1.z.string().optional(),
    maxResults: zod_1.z.number().int().positive().optional(),
    timeoutSeconds: zod_1.z.number().int().positive().optional(),
    cacheTtlMinutes: zod_1.z.number().nonnegative().optional(),
    apiKey: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    openaiCodex: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        mode: zod_1.z.union([zod_1.z.literal("cached"), zod_1.z.literal("live")]).optional(),
        allowedDomains: CodexAllowedDomainsSchema,
        contextSize: zod_1.z.union([zod_1.z.literal("low"), zod_1.z.literal("medium"), zod_1.z.literal("high")]).optional(),
        userLocation: CodexUserLocationSchema,
    })
        .strict()
        .optional(),
})
    .strict()
    .optional();
exports.ToolsWebFetchSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    provider: zod_1.z.string().optional(),
    maxChars: zod_1.z.number().int().positive().optional(),
    maxCharsCap: zod_1.z.number().int().positive().optional(),
    maxResponseBytes: zod_1.z.number().int().positive().optional(),
    timeoutSeconds: zod_1.z.number().int().positive().optional(),
    cacheTtlMinutes: zod_1.z.number().nonnegative().optional(),
    maxRedirects: zod_1.z.number().int().nonnegative().optional(),
    userAgent: zod_1.z.string().optional(),
    readability: zod_1.z.boolean().optional(),
    ssrfPolicy: zod_1.z
        .object({
        allowRfc2544BenchmarkRange: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    // Keep the legacy Firecrawl fetch shape loadable so existing installs can
    // start and then migrate cleanly through doctor.
    firecrawl: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        apiKey: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
        baseUrl: zod_1.z.string().optional(),
        onlyMainContent: zod_1.z.boolean().optional(),
        maxAgeMs: zod_1.z.number().int().nonnegative().optional(),
        timeoutSeconds: zod_1.z.number().int().positive().optional(),
    })
        .strict()
        .optional(),
})
    .strict()
    .optional();
exports.ToolsWebXSearchSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    model: zod_1.z.string().optional(),
    inlineCitations: zod_1.z.boolean().optional(),
    maxTurns: zod_1.z.number().int().optional(),
    timeoutSeconds: zod_1.z.number().int().positive().optional(),
    cacheTtlMinutes: zod_1.z.number().nonnegative().optional(),
})
    .strict()
    .optional();
exports.ToolsWebSchema = zod_1.z
    .object({
    search: exports.ToolsWebSearchSchema,
    fetch: exports.ToolsWebFetchSchema,
    x_search: exports.ToolsWebXSearchSchema,
})
    .strict()
    .optional();
exports.ToolProfileSchema = zod_1.z
    .union([zod_1.z.literal("minimal"), zod_1.z.literal("coding"), zod_1.z.literal("messaging"), zod_1.z.literal("full")])
    .optional();
function addAllowAlsoAllowConflictIssue(value, ctx, message) {
    if (value.allow && value.allow.length > 0 && value.alsoAllow && value.alsoAllow.length > 0) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message,
        });
    }
}
exports.ToolPolicyWithProfileSchema = zod_1.z
    .object({
    allow: zod_1.z.array(zod_1.z.string()).optional(),
    alsoAllow: zod_1.z.array(zod_1.z.string()).optional(),
    deny: zod_1.z.array(zod_1.z.string()).optional(),
    profile: exports.ToolProfileSchema,
})
    .strict()
    .superRefine((value, ctx) => {
    addAllowAlsoAllowConflictIssue(value, ctx, "tools.byProvider policy cannot set both allow and alsoAllow in the same scope (merge alsoAllow into allow, or remove allow and use profile + alsoAllow)");
});
// Provider docking: allowlists keyed by provider id (no schema updates when adding providers).
exports.ElevatedAllowFromSchema = zod_1.z
    .record(zod_1.z.string(), zod_1.z.array(zod_1.z.union([zod_1.z.string(), zod_1.z.number()])))
    .optional();
const ToolExecApplyPatchSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    workspaceOnly: zod_1.z.boolean().optional(),
    allowModels: zod_1.z.array(zod_1.z.string()).optional(),
})
    .strict()
    .optional();
const ToolExecSafeBinProfileSchema = zod_1.z
    .object({
    minPositional: zod_1.z.number().int().nonnegative().optional(),
    maxPositional: zod_1.z.number().int().nonnegative().optional(),
    allowedValueFlags: zod_1.z.array(zod_1.z.string()).optional(),
    deniedFlags: zod_1.z.array(zod_1.z.string()).optional(),
})
    .strict();
const ToolExecBaseShape = {
    host: zod_1.z.enum(["auto", "sandbox", "gateway", "node"]).optional(),
    security: zod_1.z.enum(["deny", "allowlist", "full"]).optional(),
    ask: zod_1.z.enum(["off", "on-miss", "always"]).optional(),
    node: zod_1.z.string().optional(),
    pathPrepend: zod_1.z.array(zod_1.z.string()).optional(),
    safeBins: zod_1.z.array(zod_1.z.string()).optional(),
    strictInlineEval: zod_1.z.boolean().optional(),
    safeBinTrustedDirs: zod_1.z.array(zod_1.z.string()).optional(),
    safeBinProfiles: zod_1.z.record(zod_1.z.string(), ToolExecSafeBinProfileSchema).optional(),
    backgroundMs: zod_1.z.number().int().positive().optional(),
    timeoutSec: zod_1.z.number().int().positive().optional(),
    cleanupMs: zod_1.z.number().int().positive().optional(),
    notifyOnExit: zod_1.z.boolean().optional(),
    notifyOnExitEmptySuccess: zod_1.z.boolean().optional(),
    applyPatch: ToolExecApplyPatchSchema,
};
const AgentToolExecSchema = zod_1.z
    .object({
    ...ToolExecBaseShape,
    approvalRunningNoticeMs: zod_1.z.number().int().nonnegative().optional(),
})
    .strict()
    .optional();
const ToolExecSchema = zod_1.z.object(ToolExecBaseShape).strict().optional();
const ToolFsSchema = zod_1.z
    .object({
    workspaceOnly: zod_1.z.boolean().optional(),
})
    .strict()
    .optional();
const ToolLoopDetectionDetectorSchema = zod_1.z
    .object({
    genericRepeat: zod_1.z.boolean().optional(),
    knownPollNoProgress: zod_1.z.boolean().optional(),
    pingPong: zod_1.z.boolean().optional(),
})
    .strict()
    .optional();
const ToolLoopDetectionSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    historySize: zod_1.z.number().int().positive().optional(),
    warningThreshold: zod_1.z.number().int().positive().optional(),
    unknownToolThreshold: zod_1.z.number().int().positive().optional(),
    criticalThreshold: zod_1.z.number().int().positive().optional(),
    globalCircuitBreakerThreshold: zod_1.z.number().int().positive().optional(),
    detectors: ToolLoopDetectionDetectorSchema,
})
    .strict()
    .superRefine((value, ctx) => {
    if (value.warningThreshold !== undefined &&
        value.criticalThreshold !== undefined &&
        value.warningThreshold >= value.criticalThreshold) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["criticalThreshold"],
            message: "tools.loopDetection.warningThreshold must be lower than criticalThreshold.",
        });
    }
    if (value.criticalThreshold !== undefined &&
        value.globalCircuitBreakerThreshold !== undefined &&
        value.criticalThreshold >= value.globalCircuitBreakerThreshold) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["globalCircuitBreakerThreshold"],
            message: "tools.loopDetection.criticalThreshold must be lower than globalCircuitBreakerThreshold.",
        });
    }
})
    .optional();
exports.SandboxSshSchema = zod_1.z
    .object({
    target: zod_1.z.string().min(1).optional(),
    command: zod_1.z.string().min(1).optional(),
    workspaceRoot: zod_1.z.string().min(1).optional(),
    strictHostKeyChecking: zod_1.z.boolean().optional(),
    updateHostKeys: zod_1.z.boolean().optional(),
    identityFile: zod_1.z.string().min(1).optional(),
    certificateFile: zod_1.z.string().min(1).optional(),
    knownHostsFile: zod_1.z.string().min(1).optional(),
    identityData: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    certificateData: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
    knownHostsData: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
})
    .strict()
    .optional();
exports.AgentSandboxSchema = zod_1.z
    .object({
    mode: zod_1.z.union([zod_1.z.literal("off"), zod_1.z.literal("non-main"), zod_1.z.literal("all")]).optional(),
    backend: zod_1.z.string().min(1).optional(),
    workspaceAccess: zod_1.z.union([zod_1.z.literal("none"), zod_1.z.literal("ro"), zod_1.z.literal("rw")]).optional(),
    sessionToolsVisibility: zod_1.z.union([zod_1.z.literal("spawned"), zod_1.z.literal("all")]).optional(),
    scope: zod_1.z.union([zod_1.z.literal("session"), zod_1.z.literal("agent"), zod_1.z.literal("shared")]).optional(),
    workspaceRoot: zod_1.z.string().optional(),
    docker: exports.SandboxDockerSchema,
    ssh: exports.SandboxSshSchema,
    browser: exports.SandboxBrowserSchema,
    prune: exports.SandboxPruneSchema,
})
    .strict()
    .superRefine((data, ctx) => {
    const blockedBrowserNetworkReason = (0, network_mode_js_1.getBlockedNetworkModeReason)({
        network: data.browser?.network,
        allowContainerNamespaceJoin: data.docker?.dangerouslyAllowContainerNamespaceJoin === true,
    });
    if (blockedBrowserNetworkReason === "container_namespace_join") {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["browser", "network"],
            message: 'Sandbox security: browser network mode "container:*" is blocked by default. ' +
                "Set sandbox.docker.dangerouslyAllowContainerNamespaceJoin=true only when you fully trust this runtime.",
        });
    }
})
    .optional();
const CommonToolPolicyFields = {
    profile: exports.ToolProfileSchema,
    allow: zod_1.z.array(zod_1.z.string()).optional(),
    alsoAllow: zod_1.z.array(zod_1.z.string()).optional(),
    deny: zod_1.z.array(zod_1.z.string()).optional(),
    byProvider: zod_1.z.record(zod_1.z.string(), exports.ToolPolicyWithProfileSchema).optional(),
};
exports.AgentToolsSchema = zod_1.z
    .object({
    ...CommonToolPolicyFields,
    elevated: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        allowFrom: exports.ElevatedAllowFromSchema,
    })
        .strict()
        .optional(),
    exec: AgentToolExecSchema,
    fs: ToolFsSchema,
    loopDetection: ToolLoopDetectionSchema,
    sandbox: zod_1.z
        .object({
        tools: exports.ToolPolicySchema,
    })
        .strict()
        .optional(),
})
    .strict()
    .superRefine((value, ctx) => {
    addAllowAlsoAllowConflictIssue(value, ctx, "agent tools cannot set both allow and alsoAllow in the same scope (merge alsoAllow into allow, or remove allow and use profile + alsoAllow)");
})
    .optional();
exports.MemorySearchSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
    sources: zod_1.z.array(zod_1.z.union([zod_1.z.literal("memory"), zod_1.z.literal("sessions")])).optional(),
    extraPaths: zod_1.z.array(zod_1.z.string()).optional(),
    qmd: zod_1.z
        .object({
        extraCollections: zod_1.z
            .array(zod_1.z
            .object({
            path: zod_1.z.string(),
            name: zod_1.z.string().optional(),
            pattern: zod_1.z.string().optional(),
        })
            .strict())
            .optional(),
    })
        .strict()
        .optional(),
    multimodal: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        modalities: zod_1.z
            .array(zod_1.z.union([zod_1.z.literal("image"), zod_1.z.literal("audio"), zod_1.z.literal("all")]))
            .optional(),
        maxFileBytes: zod_1.z.number().int().positive().optional(),
    })
        .strict()
        .optional(),
    experimental: zod_1.z
        .object({
        sessionMemory: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    provider: zod_1.z.string().optional(),
    remote: zod_1.z
        .object({
        baseUrl: zod_1.z.string().optional(),
        apiKey: zod_schema_core_js_1.SecretInputSchema.optional().register(zod_schema_sensitive_js_1.sensitive),
        headers: zod_1.z.record(zod_1.z.string(), zod_1.z.string()).optional(),
        batch: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
            wait: zod_1.z.boolean().optional(),
            concurrency: zod_1.z.number().int().positive().optional(),
            pollIntervalMs: zod_1.z.number().int().nonnegative().optional(),
            timeoutMinutes: zod_1.z.number().int().positive().optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    fallback: zod_1.z.string().optional(),
    model: zod_1.z.string().optional(),
    outputDimensionality: zod_1.z.number().int().positive().optional(),
    local: zod_1.z
        .object({
        modelPath: zod_1.z.string().optional(),
        modelCacheDir: zod_1.z.string().optional(),
    })
        .strict()
        .optional(),
    store: zod_1.z
        .object({
        driver: zod_1.z.literal("sqlite").optional(),
        path: zod_1.z.string().optional(),
        fts: zod_1.z
            .object({
            tokenizer: zod_1.z.union([zod_1.z.literal("unicode61"), zod_1.z.literal("trigram")]).optional(),
        })
            .strict()
            .optional(),
        vector: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
            extensionPath: zod_1.z.string().optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    chunking: zod_1.z
        .object({
        tokens: zod_1.z.number().int().positive().optional(),
        overlap: zod_1.z.number().int().nonnegative().optional(),
    })
        .strict()
        .optional(),
    sync: zod_1.z
        .object({
        onSessionStart: zod_1.z.boolean().optional(),
        onSearch: zod_1.z.boolean().optional(),
        watch: zod_1.z.boolean().optional(),
        watchDebounceMs: zod_1.z.number().int().nonnegative().optional(),
        intervalMinutes: zod_1.z.number().int().nonnegative().optional(),
        sessions: zod_1.z
            .object({
            deltaBytes: zod_1.z.number().int().nonnegative().optional(),
            deltaMessages: zod_1.z.number().int().nonnegative().optional(),
            postCompactionForce: zod_1.z.boolean().optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    query: zod_1.z
        .object({
        maxResults: zod_1.z.number().int().positive().optional(),
        minScore: zod_1.z.number().min(0).max(1).optional(),
        hybrid: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
            vectorWeight: zod_1.z.number().min(0).max(1).optional(),
            textWeight: zod_1.z.number().min(0).max(1).optional(),
            candidateMultiplier: zod_1.z.number().int().positive().optional(),
            mmr: zod_1.z
                .object({
                enabled: zod_1.z.boolean().optional(),
                lambda: zod_1.z.number().min(0).max(1).optional(),
            })
                .strict()
                .optional(),
            temporalDecay: zod_1.z
                .object({
                enabled: zod_1.z.boolean().optional(),
                halfLifeDays: zod_1.z.number().int().positive().optional(),
            })
                .strict()
                .optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    cache: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        maxEntries: zod_1.z.number().int().positive().optional(),
    })
        .strict()
        .optional(),
})
    .strict()
    .optional();
const AgentRuntimeAcpSchema = zod_1.z
    .object({
    agent: zod_1.z.string().optional(),
    backend: zod_1.z.string().optional(),
    mode: zod_1.z.enum(["persistent", "oneshot"]).optional(),
    cwd: zod_1.z.string().optional(),
})
    .strict()
    .optional();
const AgentRuntimeSchema = zod_1.z
    .union([
    zod_1.z
        .object({
        type: zod_1.z.literal("embedded"),
    })
        .strict(),
    zod_1.z
        .object({
        type: zod_1.z.literal("acp"),
        acp: AgentRuntimeAcpSchema,
    })
        .strict(),
])
    .optional();
exports.AgentEmbeddedHarnessSchema = zod_1.z
    .object({
    runtime: zod_1.z.string().optional(),
    fallback: zod_1.z.enum(["pi", "none"]).optional(),
})
    .strict()
    .optional();
exports.AgentEntrySchema = zod_1.z
    .object({
    id: zod_1.z.string(),
    default: zod_1.z.boolean().optional(),
    name: zod_1.z.string().optional(),
    workspace: zod_1.z.string().optional(),
    agentDir: zod_1.z.string().optional(),
    systemPromptOverride: zod_1.z.string().optional(),
    embeddedHarness: exports.AgentEmbeddedHarnessSchema,
    model: zod_schema_agent_model_js_1.AgentModelSchema.optional(),
    thinkingDefault: zod_1.z
        .enum(["off", "minimal", "low", "medium", "high", "xhigh", "adaptive"])
        .optional(),
    reasoningDefault: zod_1.z.enum(["on", "off", "stream"]).optional(),
    fastModeDefault: zod_1.z.boolean().optional(),
    skills: zod_1.z.array(zod_1.z.string()).optional(),
    memorySearch: exports.MemorySearchSchema,
    humanDelay: zod_schema_core_js_1.HumanDelaySchema.optional(),
    skillsLimits: exports.AgentSkillsLimitsSchema,
    contextLimits: exports.AgentContextLimitsSchema,
    heartbeat: exports.HeartbeatSchema,
    identity: zod_schema_core_js_1.IdentitySchema,
    groupChat: zod_schema_core_js_1.GroupChatSchema,
    subagents: zod_1.z
        .object({
        allowAgents: zod_1.z.array(zod_1.z.string()).optional(),
        model: zod_1.z
            .union([
            zod_1.z.string(),
            zod_1.z
                .object({
                primary: zod_1.z.string().optional(),
                fallbacks: zod_1.z.array(zod_1.z.string()).optional(),
            })
                .strict(),
        ])
            .optional(),
        thinking: zod_1.z.string().optional(),
        requireAgentId: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
    embeddedPi: zod_1.z
        .object({
        executionContract: zod_1.z.union([zod_1.z.literal("default"), zod_1.z.literal("strict-agentic")]).optional(),
    })
        .strict()
        .optional(),
    sandbox: exports.AgentSandboxSchema,
    params: zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()).optional(),
    tools: exports.AgentToolsSchema,
    runtime: AgentRuntimeSchema,
})
    .strict();
exports.ToolsSchema = zod_1.z
    .object({
    ...CommonToolPolicyFields,
    web: exports.ToolsWebSchema,
    media: zod_schema_core_js_1.ToolsMediaSchema,
    links: zod_schema_core_js_1.ToolsLinksSchema,
    sessions: zod_1.z
        .object({
        visibility: zod_1.z.enum(["self", "tree", "agent", "all"]).optional(),
    })
        .strict()
        .optional(),
    loopDetection: ToolLoopDetectionSchema,
    message: zod_1.z
        .object({
        allowCrossContextSend: zod_1.z.boolean().optional(),
        crossContext: zod_1.z
            .object({
            allowWithinProvider: zod_1.z.boolean().optional(),
            allowAcrossProviders: zod_1.z.boolean().optional(),
            marker: zod_1.z
                .object({
                enabled: zod_1.z.boolean().optional(),
                prefix: zod_1.z.string().optional(),
                suffix: zod_1.z.string().optional(),
            })
                .strict()
                .optional(),
        })
            .strict()
            .optional(),
        broadcast: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    agentToAgent: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        allow: zod_1.z.array(zod_1.z.string()).optional(),
    })
        .strict()
        .optional(),
    elevated: zod_1.z
        .object({
        enabled: zod_1.z.boolean().optional(),
        allowFrom: exports.ElevatedAllowFromSchema,
    })
        .strict()
        .optional(),
    exec: ToolExecSchema,
    fs: ToolFsSchema,
    subagents: zod_1.z
        .object({
        tools: exports.ToolPolicySchema,
    })
        .strict()
        .optional(),
    sandbox: zod_1.z
        .object({
        tools: exports.ToolPolicySchema,
    })
        .strict()
        .optional(),
    sessions_spawn: zod_1.z
        .object({
        attachments: zod_1.z
            .object({
            enabled: zod_1.z.boolean().optional(),
            maxTotalBytes: zod_1.z.number().optional(),
            maxFiles: zod_1.z.number().optional(),
            maxFileBytes: zod_1.z.number().optional(),
            retainOnSessionKeep: zod_1.z.boolean().optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    experimental: zod_1.z
        .object({
        planTool: zod_1.z.boolean().optional(),
    })
        .strict()
        .optional(),
})
    .strict()
    .superRefine((value, ctx) => {
    addAllowAlsoAllowConflictIssue(value, ctx, "tools cannot set both allow and alsoAllow in the same scope (merge alsoAllow into allow, or remove allow and use profile + alsoAllow)");
})
    .optional();
