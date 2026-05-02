"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startGmailWatcherWithLogs = startGmailWatcherWithLogs;
const env_js_1 = require("../infra/env.js");
const gmail_watcher_js_1 = require("./gmail-watcher.js");
async function startGmailWatcherWithLogs(params) {
    if ((0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_SKIP_GMAIL_WATCHER)) {
        params.onSkipped?.();
        return;
    }
    try {
        const gmailResult = await (0, gmail_watcher_js_1.startGmailWatcher)(params.cfg);
        if (gmailResult.started) {
            params.log.info("gmail watcher started");
            return;
        }
        if (gmailResult.reason &&
            gmailResult.reason !== "hooks not enabled" &&
            gmailResult.reason !== "no gmail account configured") {
            params.log.warn(`gmail watcher not started: ${gmailResult.reason}`);
        }
    }
    catch (err) {
        params.log.error(`gmail watcher failed to start: ${String(err)}`);
    }
}
