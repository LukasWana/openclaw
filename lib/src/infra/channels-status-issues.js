"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectChannelStatusIssues = collectChannelStatusIssues;
const index_js_1 = require("../channels/plugins/index.js");
function collectChannelStatusIssues(payload) {
    const issues = [];
    const accountsByChannel = payload.channelAccounts;
    for (const plugin of (0, index_js_1.listChannelPlugins)()) {
        const collect = plugin.status?.collectStatusIssues;
        if (!collect) {
            continue;
        }
        const raw = accountsByChannel?.[plugin.id];
        if (!Array.isArray(raw)) {
            continue;
        }
        issues.push(...collect(raw));
    }
    return issues;
}
