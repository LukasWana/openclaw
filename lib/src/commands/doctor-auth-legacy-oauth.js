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
exports.maybeRepairLegacyOAuthProfileIds = maybeRepairLegacyOAuthProfileIds;
const repair_js_1 = require("../agents/auth-profiles/repair.js");
const store_js_1 = require("../agents/auth-profiles/store.js");
async function loadProviderRuntime() {
    return Promise.resolve().then(() => __importStar(require("../plugins/providers.runtime.js")));
}
async function loadNoteRuntime() {
    return Promise.resolve().then(() => __importStar(require("../terminal/note.js")));
}
async function maybeRepairLegacyOAuthProfileIds(cfg, prompter) {
    const store = (0, store_js_1.ensureAuthProfileStore)();
    let nextCfg = cfg;
    const { resolvePluginProviders } = await loadProviderRuntime();
    const providers = resolvePluginProviders({
        config: cfg,
        env: process.env,
        mode: "setup",
    });
    for (const provider of providers) {
        for (const repairSpec of provider.oauthProfileIdRepairs ?? []) {
            const repair = (0, repair_js_1.repairOAuthProfileIdMismatch)({
                cfg: nextCfg,
                store,
                provider: provider.id,
                legacyProfileId: repairSpec.legacyProfileId,
            });
            if (!repair.migrated || repair.changes.length === 0) {
                continue;
            }
            const { note } = await loadNoteRuntime();
            note(repair.changes.map((c) => `- ${c}`).join("\n"), "Auth profiles");
            const apply = await prompter.confirm({
                message: `Update ${repairSpec.promptLabel ?? provider.label} OAuth profile id in config now?`,
                initialValue: true,
            });
            if (!apply) {
                continue;
            }
            nextCfg = repair.config;
        }
    }
    return nextCfg;
}
