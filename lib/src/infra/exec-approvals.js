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
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_EXEC_APPROVAL_DECISIONS = exports.DEFAULT_EXEC_APPROVAL_ASK_FALLBACK = exports.DEFAULT_EXEC_APPROVAL_TIMEOUT_MS = void 0;
exports.normalizeExecHost = normalizeExecHost;
exports.normalizeExecTarget = normalizeExecTarget;
exports.normalizeExecSecurity = normalizeExecSecurity;
exports.normalizeExecAsk = normalizeExecAsk;
exports.resolveExecApprovalsPath = resolveExecApprovalsPath;
exports.resolveExecApprovalsSocketPath = resolveExecApprovalsSocketPath;
exports.normalizeExecApprovals = normalizeExecApprovals;
exports.mergeExecApprovalsSocketDefaults = mergeExecApprovalsSocketDefaults;
exports.readExecApprovalsSnapshot = readExecApprovalsSnapshot;
exports.loadExecApprovals = loadExecApprovals;
exports.saveExecApprovals = saveExecApprovals;
exports.restoreExecApprovalsSnapshot = restoreExecApprovalsSnapshot;
exports.ensureExecApprovals = ensureExecApprovals;
exports.resolveExecApprovals = resolveExecApprovals;
exports.resolveExecApprovalsFromFile = resolveExecApprovalsFromFile;
exports.requiresExecApproval = requiresExecApproval;
exports.hasDurableExecApproval = hasDurableExecApproval;
exports.recordAllowlistUse = recordAllowlistUse;
exports.recordAllowlistMatchesUse = recordAllowlistMatchesUse;
exports.addAllowlistEntry = addAllowlistEntry;
exports.addDurableCommandApproval = addDurableCommandApproval;
exports.persistAllowAlwaysPatterns = persistAllowAlwaysPatterns;
exports.minSecurity = minSecurity;
exports.maxAsk = maxAsk;
exports.resolveExecApprovalAllowedDecisions = resolveExecApprovalAllowedDecisions;
exports.resolveExecApprovalRequestAllowedDecisions = resolveExecApprovalRequestAllowedDecisions;
exports.isExecApprovalDecisionAllowed = isExecApprovalDecisionAllowed;
exports.requestExecApprovalViaSocket = requestExecApprovalViaSocket;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const exec_approvals_allowlist_js_1 = require("./exec-approvals-allowlist.js");
const home_dir_js_1 = require("./home-dir.js");
const jsonl_socket_js_1 = require("./jsonl-socket.js");
__exportStar(require("./exec-approvals-analysis.js"), exports);
__exportStar(require("./exec-approvals-allowlist.js"), exports);
function normalizeExecHost(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (normalized === "sandbox" || normalized === "gateway" || normalized === "node") {
        return normalized;
    }
    return null;
}
function normalizeExecTarget(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (normalized === "auto") {
        return normalized;
    }
    return normalizeExecHost(normalized);
}
/** Coerce a raw JSON field to string, returning undefined for non-string types. */
const toStringOrUndefined = string_coerce_js_1.readStringValue;
function normalizeExecSecurity(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (normalized === "deny" || normalized === "allowlist" || normalized === "full") {
        return normalized;
    }
    return null;
}
function normalizeExecAsk(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (normalized === "off" || normalized === "on-miss" || normalized === "always") {
        return normalized;
    }
    return null;
}
// Keep CLI + gateway defaults in sync.
exports.DEFAULT_EXEC_APPROVAL_TIMEOUT_MS = 1800000;
const DEFAULT_SECURITY = "full";
const DEFAULT_ASK = "off";
exports.DEFAULT_EXEC_APPROVAL_ASK_FALLBACK = "full";
const DEFAULT_AUTO_ALLOW_SKILLS = false;
const DEFAULT_SOCKET = "~/.openclaw/exec-approvals.sock";
const DEFAULT_FILE = "~/.openclaw/exec-approvals.json";
function hashExecApprovalsRaw(raw) {
    return node_crypto_1.default
        .createHash("sha256")
        .update(raw ?? "")
        .digest("hex");
}
function resolveExecApprovalsPath() {
    return (0, home_dir_js_1.expandHomePrefix)(DEFAULT_FILE);
}
function resolveExecApprovalsSocketPath() {
    return (0, home_dir_js_1.expandHomePrefix)(DEFAULT_SOCKET);
}
function normalizeAllowlistPattern(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value) ?? "";
    return trimmed ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed) : null;
}
function mergeLegacyAgent(current, legacy) {
    const allowlist = [];
    const seen = new Set();
    const pushEntry = (entry) => {
        const patternKey = normalizeAllowlistPattern(entry.pattern);
        if (!patternKey) {
            return;
        }
        const key = `${patternKey}\x00${entry.argPattern?.trim() ?? ""}`;
        if (seen.has(key)) {
            return;
        }
        seen.add(key);
        allowlist.push(entry);
    };
    for (const entry of current.allowlist ?? []) {
        pushEntry(entry);
    }
    for (const entry of legacy.allowlist ?? []) {
        pushEntry(entry);
    }
    return {
        security: current.security ?? legacy.security,
        ask: current.ask ?? legacy.ask,
        askFallback: current.askFallback ?? legacy.askFallback,
        autoAllowSkills: current.autoAllowSkills ?? legacy.autoAllowSkills,
        allowlist: allowlist.length > 0 ? allowlist : undefined,
    };
}
function ensureDir(filePath) {
    const dir = node_path_1.default.dirname(filePath);
    assertNoSymlinkPathComponents(dir, (0, home_dir_js_1.resolveRequiredHomeDir)());
    node_fs_1.default.mkdirSync(dir, { recursive: true });
    const dirStat = node_fs_1.default.lstatSync(dir);
    if (!dirStat.isDirectory() || dirStat.isSymbolicLink()) {
        throw new Error(`Refusing to use unsafe exec approvals directory: ${dir}`);
    }
    return dir;
}
function assertNoSymlinkPathComponents(targetPath, trustedRoot) {
    const resolvedTarget = node_path_1.default.resolve(targetPath);
    const resolvedRoot = node_path_1.default.resolve(trustedRoot);
    if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(`${resolvedRoot}${node_path_1.default.sep}`)) {
        return;
    }
    const relative = node_path_1.default.relative(resolvedRoot, resolvedTarget);
    const segments = relative && relative !== "." ? relative.split(node_path_1.default.sep) : [];
    let current = resolvedRoot;
    for (const segment of [".", ...segments]) {
        if (segment !== ".") {
            current = node_path_1.default.join(current, segment);
        }
        try {
            const stat = node_fs_1.default.lstatSync(current);
            if (stat.isSymbolicLink()) {
                throw new Error(`Refusing to traverse symlink in exec approvals path: ${current}`);
            }
        }
        catch (err) {
            if (err.code !== "ENOENT") {
                throw err;
            }
        }
    }
}
function assertSafeExecApprovalsDestination(filePath) {
    try {
        const stat = node_fs_1.default.lstatSync(filePath);
        if (stat.isSymbolicLink()) {
            throw new Error(`Refusing to write exec approvals via symlink: ${filePath}`);
        }
    }
    catch (err) {
        if (err.code !== "ENOENT") {
            throw err;
        }
    }
}
// Coerce legacy/corrupted allowlists into `ExecAllowlistEntry[]` before we spread
// entries to add ids (spreading strings creates {"0":"l","1":"s",...}).
function coerceAllowlistEntries(allowlist) {
    if (!Array.isArray(allowlist) || allowlist.length === 0) {
        return Array.isArray(allowlist) ? allowlist : undefined;
    }
    let changed = false;
    const result = [];
    for (const item of allowlist) {
        if (typeof item === "string") {
            const trimmed = item.trim();
            if (trimmed) {
                result.push({ pattern: trimmed });
                changed = true;
            }
            else {
                changed = true; // dropped empty string
            }
        }
        else if (item && typeof item === "object" && !Array.isArray(item)) {
            const pattern = item.pattern;
            if (typeof pattern === "string" && pattern.trim().length > 0) {
                result.push(item);
            }
            else {
                changed = true; // dropped invalid entry
            }
        }
        else {
            changed = true; // dropped invalid entry
        }
    }
    return changed ? (result.length > 0 ? result : undefined) : allowlist;
}
function ensureAllowlistIds(allowlist) {
    if (!Array.isArray(allowlist) || allowlist.length === 0) {
        return allowlist;
    }
    let changed = false;
    const next = allowlist.map((entry) => {
        if (entry.id) {
            return entry;
        }
        changed = true;
        return { ...entry, id: node_crypto_1.default.randomUUID() };
    });
    return changed ? next : allowlist;
}
function stripAllowlistCommandText(allowlist) {
    if (!Array.isArray(allowlist) || allowlist.length === 0) {
        return allowlist;
    }
    let changed = false;
    const next = allowlist.map((entry) => {
        if (typeof entry.commandText !== "string") {
            return entry;
        }
        changed = true;
        const { commandText: _commandText, ...rest } = entry;
        return rest;
    });
    return changed ? next : allowlist;
}
function sanitizeExecApprovalPolicy(policy) {
    const security = toStringOrUndefined(policy?.security)?.trim();
    const ask = toStringOrUndefined(policy?.ask)?.trim();
    const askFallback = toStringOrUndefined(policy?.askFallback)?.trim();
    return {
        security: security === "deny" || security === "allowlist" || security === "full" ? security : undefined,
        ask: ask === "off" || ask === "on-miss" || ask === "always" ? ask : undefined,
        askFallback: askFallback === "deny" || askFallback === "allowlist" || askFallback === "full"
            ? askFallback
            : undefined,
        autoAllowSkills: policy?.autoAllowSkills,
    };
}
function normalizeExecApprovals(file) {
    const socketPath = file.socket?.path?.trim();
    const token = file.socket?.token?.trim();
    const agents = { ...file.agents };
    const legacyDefault = agents.default;
    if (legacyDefault) {
        const main = agents[session_key_js_1.DEFAULT_AGENT_ID];
        agents[session_key_js_1.DEFAULT_AGENT_ID] = main ? mergeLegacyAgent(main, legacyDefault) : legacyDefault;
        delete agents.default;
    }
    for (const [key, agent] of Object.entries(agents)) {
        const coerced = coerceAllowlistEntries(agent.allowlist);
        const withIds = ensureAllowlistIds(coerced);
        const allowlist = stripAllowlistCommandText(withIds);
        const sanitizedPolicy = sanitizeExecApprovalPolicy(agent);
        const agentChanged = allowlist !== agent.allowlist ||
            sanitizedPolicy.security !== agent.security ||
            sanitizedPolicy.ask !== agent.ask ||
            sanitizedPolicy.askFallback !== agent.askFallback;
        if (agentChanged) {
            agents[key] = {
                ...agent,
                allowlist,
                security: sanitizedPolicy.security,
                ask: sanitizedPolicy.ask,
                askFallback: sanitizedPolicy.askFallback,
            };
        }
    }
    const sanitizedDefaults = sanitizeExecApprovalPolicy(file.defaults);
    const normalized = {
        version: 1,
        socket: {
            path: socketPath && socketPath.length > 0 ? socketPath : undefined,
            token: token && token.length > 0 ? token : undefined,
        },
        defaults: {
            ...sanitizedDefaults,
        },
        agents,
    };
    return normalized;
}
function mergeExecApprovalsSocketDefaults(params) {
    const currentSocketPath = params.current?.socket?.path?.trim();
    const currentToken = params.current?.socket?.token?.trim();
    const socketPath = params.normalized.socket?.path?.trim() ?? currentSocketPath ?? resolveExecApprovalsSocketPath();
    const token = params.normalized.socket?.token?.trim() ?? currentToken ?? "";
    return {
        ...params.normalized,
        socket: {
            path: socketPath,
            token,
        },
    };
}
function generateToken() {
    return node_crypto_1.default.randomBytes(24).toString("base64url");
}
function readExecApprovalsSnapshot() {
    const filePath = resolveExecApprovalsPath();
    if (!node_fs_1.default.existsSync(filePath)) {
        const file = normalizeExecApprovals({ version: 1, agents: {} });
        return {
            path: filePath,
            exists: false,
            raw: null,
            file,
            hash: hashExecApprovalsRaw(null),
        };
    }
    const raw = node_fs_1.default.readFileSync(filePath, "utf8");
    let parsed = null;
    try {
        parsed = JSON.parse(raw);
    }
    catch {
        parsed = null;
    }
    const file = parsed?.version === 1
        ? normalizeExecApprovals(parsed)
        : normalizeExecApprovals({ version: 1, agents: {} });
    return {
        path: filePath,
        exists: true,
        raw,
        file,
        hash: hashExecApprovalsRaw(raw),
    };
}
function loadExecApprovals() {
    const filePath = resolveExecApprovalsPath();
    try {
        if (!node_fs_1.default.existsSync(filePath)) {
            return normalizeExecApprovals({ version: 1, agents: {} });
        }
        const raw = node_fs_1.default.readFileSync(filePath, "utf8");
        const parsed = JSON.parse(raw);
        if (parsed?.version !== 1) {
            return normalizeExecApprovals({ version: 1, agents: {} });
        }
        return normalizeExecApprovals(parsed);
    }
    catch {
        return normalizeExecApprovals({ version: 1, agents: {} });
    }
}
function saveExecApprovals(file) {
    const filePath = resolveExecApprovalsPath();
    const raw = `${JSON.stringify(file, null, 2)}\n`;
    writeExecApprovalsRaw(filePath, raw);
}
function writeExecApprovalsRaw(filePath, raw) {
    const dir = ensureDir(filePath);
    assertSafeExecApprovalsDestination(filePath);
    const tempPath = node_path_1.default.join(dir, `.exec-approvals.${process.pid}.${node_crypto_1.default.randomUUID()}.tmp`);
    let tempWritten = false;
    try {
        node_fs_1.default.writeFileSync(tempPath, raw, { mode: 0o600, flag: "wx" });
        tempWritten = true;
        node_fs_1.default.renameSync(tempPath, filePath);
    }
    finally {
        if (tempWritten && node_fs_1.default.existsSync(tempPath)) {
            node_fs_1.default.rmSync(tempPath, { force: true });
        }
    }
    try {
        node_fs_1.default.chmodSync(filePath, 0o600);
    }
    catch {
        // best-effort on platforms without chmod
    }
}
function restoreExecApprovalsSnapshot(snapshot) {
    if (!snapshot.exists) {
        node_fs_1.default.rmSync(snapshot.path, { force: true });
        return;
    }
    if (snapshot.raw !== null) {
        writeExecApprovalsRaw(snapshot.path, snapshot.raw);
        return;
    }
    saveExecApprovals(snapshot.file);
}
function ensureExecApprovals() {
    const loaded = loadExecApprovals();
    const next = normalizeExecApprovals(loaded);
    const socketPath = next.socket?.path?.trim();
    const token = next.socket?.token?.trim();
    const updated = {
        ...next,
        socket: {
            path: socketPath && socketPath.length > 0 ? socketPath : resolveExecApprovalsSocketPath(),
            token: token && token.length > 0 ? token : generateToken(),
        },
    };
    saveExecApprovals(updated);
    return updated;
}
function isExecSecurity(value) {
    return value === "allowlist" || value === "full" || value === "deny";
}
function isExecAsk(value) {
    return value === "always" || value === "off" || value === "on-miss";
}
function normalizeSecurity(value, fallback) {
    return isExecSecurity(value) ? value : fallback;
}
function normalizeAsk(value, fallback) {
    return isExecAsk(value) ? value : fallback;
}
function resolveDefaultSecurityField(params) {
    const defaultValue = params.defaults[params.field];
    if (isExecSecurity(defaultValue)) {
        return {
            value: defaultValue,
            source: `defaults.${params.field}`,
        };
    }
    return {
        value: params.fallback,
        source: null,
    };
}
function resolveDefaultAskField(params) {
    if (isExecAsk(params.defaults.ask)) {
        return {
            value: params.defaults.ask,
            source: "defaults.ask",
        };
    }
    return {
        value: params.fallback,
        source: null,
    };
}
function resolveAgentSecurityField(params) {
    const fallbackField = resolveDefaultSecurityField({
        field: params.field,
        defaults: params.defaults,
        fallback: params.fallback,
    });
    const rawAgentValue = params.rawAgent[params.field];
    if (rawAgentValue != null) {
        if (isExecSecurity(params.agent[params.field])) {
            return {
                value: params.agent[params.field],
                source: `agents.${params.agentKey}.${params.field}`,
            };
        }
        return fallbackField;
    }
    const rawWildcardValue = params.rawWildcard[params.field];
    if (rawWildcardValue != null) {
        if (isExecSecurity(params.wildcard[params.field])) {
            return {
                value: params.wildcard[params.field],
                source: `agents.*.${params.field}`,
            };
        }
        return fallbackField;
    }
    return fallbackField;
}
function resolveAgentAskField(params) {
    const fallbackField = resolveDefaultAskField({
        defaults: params.defaults,
        fallback: params.fallback,
    });
    if (params.rawAgent.ask != null) {
        if (isExecAsk(params.agent.ask)) {
            return {
                value: params.agent.ask,
                source: `agents.${params.agentKey}.ask`,
            };
        }
        return fallbackField;
    }
    if (params.rawWildcard.ask != null) {
        if (isExecAsk(params.wildcard.ask)) {
            return {
                value: params.wildcard.ask,
                source: "agents.*.ask",
            };
        }
        return fallbackField;
    }
    return fallbackField;
}
function resolveExecApprovals(agentId, overrides) {
    const file = ensureExecApprovals();
    return resolveExecApprovalsFromFile({
        file,
        agentId,
        overrides,
        path: resolveExecApprovalsPath(),
        socketPath: (0, home_dir_js_1.expandHomePrefix)(file.socket?.path ?? resolveExecApprovalsSocketPath()),
        token: file.socket?.token ?? "",
    });
}
function resolveExecApprovalsFromFile(params) {
    const rawFile = params.file;
    const file = normalizeExecApprovals(params.file);
    const defaults = file.defaults ?? {};
    const agentKey = params.agentId ?? session_key_js_1.DEFAULT_AGENT_ID;
    const agent = file.agents?.[agentKey] ?? {};
    const wildcard = file.agents?.["*"] ?? {};
    const rawAgent = rawFile.agents?.[agentKey] ?? {};
    const rawWildcard = rawFile.agents?.["*"] ?? {};
    const fallbackSecurity = params.overrides?.security ?? DEFAULT_SECURITY;
    const fallbackAsk = params.overrides?.ask ?? DEFAULT_ASK;
    const fallbackAskFallback = params.overrides?.askFallback ?? exports.DEFAULT_EXEC_APPROVAL_ASK_FALLBACK;
    const fallbackAutoAllowSkills = params.overrides?.autoAllowSkills ?? DEFAULT_AUTO_ALLOW_SKILLS;
    const resolvedDefaults = {
        security: normalizeSecurity(defaults.security, fallbackSecurity),
        ask: normalizeAsk(defaults.ask, fallbackAsk),
        askFallback: normalizeSecurity(defaults.askFallback ?? fallbackAskFallback, fallbackAskFallback),
        autoAllowSkills: defaults.autoAllowSkills ?? fallbackAutoAllowSkills,
    };
    const resolvedAgentSecurity = resolveAgentSecurityField({
        field: "security",
        defaults,
        agent,
        rawAgent,
        wildcard,
        rawWildcard,
        agentKey,
        fallback: resolvedDefaults.security,
    });
    const resolvedAgentAsk = resolveAgentAskField({
        defaults,
        agent,
        rawAgent,
        wildcard,
        rawWildcard,
        agentKey,
        fallback: resolvedDefaults.ask,
    });
    const resolvedAgentAskFallback = resolveAgentSecurityField({
        field: "askFallback",
        defaults,
        agent,
        rawAgent,
        wildcard,
        rawWildcard,
        agentKey,
        fallback: resolvedDefaults.askFallback,
    });
    const resolvedAgent = {
        security: resolvedAgentSecurity.value,
        ask: resolvedAgentAsk.value,
        askFallback: resolvedAgentAskFallback.value,
        autoAllowSkills: agent.autoAllowSkills ?? wildcard.autoAllowSkills ?? resolvedDefaults.autoAllowSkills,
    };
    const allowlist = [
        ...(Array.isArray(wildcard.allowlist) ? wildcard.allowlist : []),
        ...(Array.isArray(agent.allowlist) ? agent.allowlist : []),
    ];
    return {
        path: params.path ?? resolveExecApprovalsPath(),
        socketPath: (0, home_dir_js_1.expandHomePrefix)(params.socketPath ?? file.socket?.path ?? resolveExecApprovalsSocketPath()),
        token: params.token ?? file.socket?.token ?? "",
        defaults: resolvedDefaults,
        agent: resolvedAgent,
        agentSources: {
            security: resolvedAgentSecurity.source,
            ask: resolvedAgentAsk.source,
            askFallback: resolvedAgentAskFallback.source,
        },
        allowlist,
        file,
    };
}
function requiresExecApproval(params) {
    if (params.ask === "always") {
        return true;
    }
    if (params.durableApprovalSatisfied === true) {
        return false;
    }
    return (params.ask === "on-miss" &&
        params.security === "allowlist" &&
        (!params.analysisOk || !params.allowlistSatisfied));
}
function hasDurableExecApproval(params) {
    return (hasExactCommandDurableExecApproval({
        allowlist: params.allowlist,
        commandText: params.commandText,
    }) ||
        hasSegmentDurableExecApproval({
            analysisOk: params.analysisOk,
            segmentAllowlistEntries: params.segmentAllowlistEntries,
        }));
}
function buildDurableCommandApprovalPattern(commandText) {
    const digest = node_crypto_1.default.createHash("sha256").update(commandText).digest("hex").slice(0, 16);
    return `=command:${digest}`;
}
function hasExactCommandDurableExecApproval(params) {
    const normalizedCommand = params.commandText?.trim();
    if (!normalizedCommand) {
        return false;
    }
    const commandPattern = buildDurableCommandApprovalPattern(normalizedCommand);
    return (params.allowlist ?? []).some((entry) => entry.source === "allow-always" &&
        (entry.pattern === commandPattern ||
            (typeof entry.commandText === "string" && entry.commandText.trim() === normalizedCommand)));
}
function hasSegmentDurableExecApproval(params) {
    return (params.analysisOk &&
        params.segmentAllowlistEntries.length > 0 &&
        params.segmentAllowlistEntries.every((entry) => entry?.source === "allow-always"));
}
function recordAllowlistUse(approvals, agentId, entry, command, resolvedPath) {
    const target = agentId ?? session_key_js_1.DEFAULT_AGENT_ID;
    const agents = approvals.agents ?? {};
    const existing = agents[target] ?? {};
    const allowlist = Array.isArray(existing.allowlist) ? existing.allowlist : [];
    const nextAllowlist = allowlist.map((item) => item.pattern === entry.pattern &&
        (item.argPattern ?? undefined) === (entry.argPattern ?? undefined)
        ? {
            ...item,
            id: item.id ?? node_crypto_1.default.randomUUID(),
            lastUsedAt: Date.now(),
            lastUsedCommand: command,
            lastResolvedPath: resolvedPath,
        }
        : item);
    agents[target] = { ...existing, allowlist: nextAllowlist };
    approvals.agents = agents;
    saveExecApprovals(approvals);
}
function buildAllowlistEntryMatchKey(entry) {
    return `${entry.pattern}\x00${entry.argPattern?.trim() ?? ""}`;
}
function recordAllowlistMatchesUse(params) {
    if (params.matches.length === 0) {
        return;
    }
    const seen = new Set();
    for (const match of params.matches) {
        if (!match.pattern) {
            continue;
        }
        const key = buildAllowlistEntryMatchKey(match);
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        recordAllowlistUse(params.approvals, params.agentId, match, params.command, params.resolvedPath);
    }
}
function addAllowlistEntry(approvals, agentId, pattern, options) {
    const target = agentId ?? session_key_js_1.DEFAULT_AGENT_ID;
    const agents = approvals.agents ?? {};
    const existing = agents[target] ?? {};
    const allowlist = Array.isArray(existing.allowlist) ? existing.allowlist : [];
    const trimmed = pattern.trim();
    if (!trimmed) {
        return;
    }
    const trimmedArgPattern = (0, string_coerce_js_1.normalizeOptionalString)(options?.argPattern);
    const existingEntry = allowlist.find((entry) => entry.pattern === trimmed && (entry.argPattern ?? undefined) === trimmedArgPattern);
    if (existingEntry && (!options?.source || existingEntry.source === options.source)) {
        return;
    }
    const now = Date.now();
    const nextAllowlist = existingEntry
        ? allowlist.map((entry) => entry.pattern === trimmed
            ? {
                ...entry,
                argPattern: trimmedArgPattern,
                source: options?.source ?? entry.source,
                lastUsedAt: now,
            }
            : entry)
        : [
            ...allowlist,
            {
                id: node_crypto_1.default.randomUUID(),
                pattern: trimmed,
                argPattern: trimmedArgPattern,
                source: options?.source,
                lastUsedAt: now,
            },
        ];
    agents[target] = { ...existing, allowlist: nextAllowlist };
    approvals.agents = agents;
    saveExecApprovals(approvals);
}
function addDurableCommandApproval(approvals, agentId, commandText) {
    const normalized = commandText.trim();
    if (!normalized) {
        return;
    }
    addAllowlistEntry(approvals, agentId, buildDurableCommandApprovalPattern(normalized), {
        source: "allow-always",
    });
}
function persistAllowAlwaysPatterns(params) {
    const patterns = (0, exec_approvals_allowlist_js_1.resolveAllowAlwaysPatternEntries)({
        segments: params.segments,
        cwd: params.cwd,
        env: params.env,
        platform: params.platform,
        strictInlineEval: params.strictInlineEval,
    });
    for (const pattern of patterns) {
        if (!pattern.pattern) {
            continue;
        }
        addAllowlistEntry(params.approvals, params.agentId, pattern.pattern, {
            argPattern: pattern.argPattern,
            source: "allow-always",
        });
    }
    return patterns;
}
function minSecurity(a, b) {
    const order = { deny: 0, allowlist: 1, full: 2 };
    return order[a] <= order[b] ? a : b;
}
function maxAsk(a, b) {
    const order = { off: 0, "on-miss": 1, always: 2 };
    return order[a] >= order[b] ? a : b;
}
exports.DEFAULT_EXEC_APPROVAL_DECISIONS = [
    "allow-once",
    "allow-always",
    "deny",
];
function resolveExecApprovalAllowedDecisions(params) {
    const ask = normalizeExecAsk(params?.ask);
    if (ask === "always") {
        return ["allow-once", "deny"];
    }
    return exports.DEFAULT_EXEC_APPROVAL_DECISIONS;
}
function resolveExecApprovalRequestAllowedDecisions(params) {
    const explicit = Array.isArray(params?.allowedDecisions)
        ? params.allowedDecisions.filter((decision) => decision === "allow-once" || decision === "allow-always" || decision === "deny")
        : [];
    return explicit.length > 0 ? explicit : resolveExecApprovalAllowedDecisions({ ask: params?.ask });
}
function isExecApprovalDecisionAllowed(params) {
    return resolveExecApprovalAllowedDecisions({ ask: params.ask }).includes(params.decision);
}
async function requestExecApprovalViaSocket(params) {
    const { socketPath, token, request } = params;
    if (!socketPath || !token) {
        return null;
    }
    const timeoutMs = params.timeoutMs ?? 15000;
    const payload = JSON.stringify({
        type: "request",
        token,
        id: node_crypto_1.default.randomUUID(),
        request,
    });
    return await (0, jsonl_socket_js_1.requestJsonlSocket)({
        socketPath,
        requestLine: payload,
        timeoutMs,
        accept: (value) => {
            const msg = value;
            if (msg?.type === "decision" && msg.decision) {
                return msg.decision;
            }
            return undefined;
        },
    });
}
