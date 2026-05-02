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
exports.sessionsCommand = sessionsCommand;
const defaults_js_1 = require("../agents/defaults.js");
const config_js_1 = require("../config/config.js");
const sessions_js_1 = require("../config/sessions.js");
const globals_js_1 = require("../globals.js");
const session_key_js_1 = require("../routing/session-key.js");
const runtime_js_1 = require("../runtime.js");
const theme_js_1 = require("../terminal/theme.js");
const session_store_targets_js_1 = require("./session-store-targets.js");
const sessions_display_model_js_1 = require("./sessions-display-model.js");
const sessions_table_js_1 = require("./sessions-table.js");
const AGENT_PAD = 10;
const KIND_PAD = 6;
const TOKENS_PAD = 20;
let contextLookupRuntimePromise = null;
const formatKTokens = (value) => `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
const colorByPct = (label, pct, rich) => {
    if (!rich || pct === null) {
        return label;
    }
    if (pct >= 95) {
        return theme_js_1.theme.error(label);
    }
    if (pct >= 80) {
        return theme_js_1.theme.warn(label);
    }
    if (pct >= 60) {
        return theme_js_1.theme.success(label);
    }
    return theme_js_1.theme.muted(label);
};
const formatTokensCell = (total, contextTokens, rich) => {
    if (total === undefined) {
        const ctxLabel = contextTokens ? formatKTokens(contextTokens) : "?";
        const label = `unknown/${ctxLabel} (?%)`;
        return rich ? theme_js_1.theme.muted(label.padEnd(TOKENS_PAD)) : label.padEnd(TOKENS_PAD);
    }
    const totalLabel = formatKTokens(total);
    const ctxLabel = contextTokens ? formatKTokens(contextTokens) : "?";
    const pct = contextTokens ? Math.min(999, Math.round((total / contextTokens) * 100)) : null;
    const label = `${totalLabel}/${ctxLabel} (${pct ?? "?"}%)`;
    const padded = label.padEnd(TOKENS_PAD);
    return colorByPct(padded, pct, rich);
};
async function lookupContextTokensForDisplay(model) {
    contextLookupRuntimePromise ?? (contextLookupRuntimePromise = Promise.resolve().then(() => __importStar(require("../agents/context.js"))));
    const { lookupContextTokens } = await contextLookupRuntimePromise;
    return lookupContextTokens(model, { allowAsyncLoad: false });
}
function classifySessionKey(key, entry) {
    if (key === "global") {
        return "global";
    }
    if (key === "unknown") {
        return "unknown";
    }
    if (entry?.chatType === "group" || entry?.chatType === "channel") {
        return "group";
    }
    if (key.includes(":group:") || key.includes(":channel:")) {
        return "group";
    }
    return "direct";
}
const formatKindCell = (kind, rich) => {
    const label = kind.padEnd(KIND_PAD);
    if (!rich) {
        return label;
    }
    if (kind === "group") {
        return theme_js_1.theme.accentBright(label);
    }
    if (kind === "global") {
        return theme_js_1.theme.warn(label);
    }
    if (kind === "direct") {
        return theme_js_1.theme.accent(label);
    }
    return theme_js_1.theme.muted(label);
};
async function sessionsCommand(opts, runtime) {
    const aggregateAgents = opts.allAgents === true;
    const cfg = (0, config_js_1.loadConfig)();
    const displayDefaults = (0, sessions_display_model_js_1.resolveSessionDisplayDefaults)(cfg);
    const configuredContextTokens = cfg.agents?.defaults?.contextTokens;
    const configContextTokens = configuredContextTokens ??
        (await lookupContextTokensForDisplay(displayDefaults.model)) ??
        defaults_js_1.DEFAULT_CONTEXT_TOKENS;
    const targets = (0, session_store_targets_js_1.resolveSessionStoreTargetsOrExit)({
        cfg,
        opts: {
            store: opts.store,
            agent: opts.agent,
            allAgents: opts.allAgents,
        },
        runtime,
    });
    if (!targets) {
        return;
    }
    let activeMinutes;
    if (opts.active !== undefined) {
        const parsed = Number.parseInt(opts.active, 10);
        if (Number.isNaN(parsed) || parsed <= 0) {
            runtime.error("--active must be a positive integer (minutes)");
            runtime.exit(1);
            return;
        }
        activeMinutes = parsed;
    }
    const rows = targets
        .flatMap((target) => {
        const store = (0, sessions_js_1.loadSessionStore)(target.storePath);
        return (0, sessions_table_js_1.toSessionDisplayRows)(store).map((row) => ({
            ...row,
            agentId: (0, session_key_js_1.parseAgentSessionKey)(row.key)?.agentId ?? target.agentId,
            kind: classifySessionKey(row.key, store[row.key]),
        }));
    })
        .filter((row) => {
        if (activeMinutes === undefined) {
            return true;
        }
        if (!row.updatedAt) {
            return false;
        }
        return Date.now() - row.updatedAt <= activeMinutes * 60000;
    })
        .toSorted((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    if (opts.json) {
        const multi = targets.length > 1;
        const aggregate = aggregateAgents || multi;
        (0, runtime_js_1.writeRuntimeJson)(runtime, {
            path: aggregate ? null : (targets[0]?.storePath ?? null),
            stores: aggregate
                ? targets.map((target) => ({
                    agentId: target.agentId,
                    path: target.storePath,
                }))
                : undefined,
            allAgents: aggregateAgents ? true : undefined,
            count: rows.length,
            activeMinutes: activeMinutes ?? null,
            sessions: await Promise.all(rows.map(async (r) => {
                const model = (0, sessions_display_model_js_1.resolveSessionDisplayModel)(cfg, r);
                return {
                    ...r,
                    totalTokens: (0, sessions_js_1.resolveFreshSessionTotalTokens)(r) ?? null,
                    totalTokensFresh: typeof r.totalTokens === "number" ? r.totalTokensFresh !== false : false,
                    contextTokens: r.contextTokens ??
                        configuredContextTokens ??
                        (await lookupContextTokensForDisplay(model)) ??
                        configContextTokens ??
                        null,
                    model,
                };
            })),
        });
        return;
    }
    if (targets.length === 1 && !aggregateAgents) {
        runtime.log((0, globals_js_1.info)(`Session store: ${targets[0]?.storePath}`));
    }
    else {
        runtime.log((0, globals_js_1.info)(`Session stores: ${targets.length} (${targets.map((t) => t.agentId).join(", ")})`));
    }
    runtime.log((0, globals_js_1.info)(`Sessions listed: ${rows.length}`));
    if (activeMinutes) {
        runtime.log((0, globals_js_1.info)(`Filtered to last ${activeMinutes} minute(s)`));
    }
    if (rows.length === 0) {
        runtime.log("No sessions found.");
        return;
    }
    const rich = (0, theme_js_1.isRich)();
    const showAgentColumn = aggregateAgents || targets.length > 1;
    const header = [
        ...(showAgentColumn ? ["Agent".padEnd(AGENT_PAD)] : []),
        "Kind".padEnd(KIND_PAD),
        "Key".padEnd(sessions_table_js_1.SESSION_KEY_PAD),
        "Age".padEnd(sessions_table_js_1.SESSION_AGE_PAD),
        "Model".padEnd(sessions_table_js_1.SESSION_MODEL_PAD),
        "Tokens (ctx %)".padEnd(TOKENS_PAD),
        "Flags",
    ].join(" ");
    runtime.log(rich ? theme_js_1.theme.heading(header) : header);
    for (const row of rows) {
        const model = (0, sessions_display_model_js_1.resolveSessionDisplayModel)(cfg, row);
        const contextTokens = row.contextTokens ??
            configuredContextTokens ??
            (await lookupContextTokensForDisplay(model)) ??
            configContextTokens;
        const total = (0, sessions_js_1.resolveFreshSessionTotalTokens)(row);
        const line = [
            ...(showAgentColumn
                ? [rich ? theme_js_1.theme.accentBright(row.agentId.padEnd(AGENT_PAD)) : row.agentId.padEnd(AGENT_PAD)]
                : []),
            formatKindCell(row.kind, rich),
            (0, sessions_table_js_1.formatSessionKeyCell)(row.key, rich),
            (0, sessions_table_js_1.formatSessionAgeCell)(row.updatedAt, rich),
            (0, sessions_table_js_1.formatSessionModelCell)(model, rich),
            formatTokensCell(total, contextTokens ?? null, rich),
            (0, sessions_table_js_1.formatSessionFlagsCell)(row, rich),
        ].join(" ");
        runtime.log(line.trimEnd());
    }
}
