"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cleanupBrowserSessionsForLifecycleEnd = cleanupBrowserSessionsForLifecycleEnd;
const non_fatal_cleanup_js_1 = require("./infra/non-fatal-cleanup.js");
const browser_maintenance_js_1 = require("./plugin-sdk/browser-maintenance.js");
function normalizeSessionKeys(sessionKeys) {
    const keys = new Set();
    for (const sessionKey of sessionKeys) {
        const normalized = sessionKey.trim();
        if (normalized) {
            keys.add(normalized);
        }
    }
    return [...keys];
}
async function cleanupBrowserSessionsForLifecycleEnd(params) {
    const sessionKeys = normalizeSessionKeys(params.sessionKeys);
    if (sessionKeys.length === 0) {
        return;
    }
    await (0, non_fatal_cleanup_js_1.runBestEffortCleanup)({
        cleanup: async () => {
            await (0, browser_maintenance_js_1.closeTrackedBrowserTabsForSessions)({
                sessionKeys,
                onWarn: params.onWarn,
            });
        },
        onError: params.onError,
    });
}
