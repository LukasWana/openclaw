"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.statusScanRuntime = void 0;
const channels_status_issues_js_1 = require("../infra/channels-status-issues.js");
const channels_js_1 = require("./status-all/channels.js");
exports.statusScanRuntime = {
    collectChannelStatusIssues: channels_status_issues_js_1.collectChannelStatusIssues,
    buildChannelsTable: channels_js_1.buildChannelsTable,
};
