"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pruneStaleCommandPolls = pruneStaleCommandPolls;
const command_poll_backoff_js_1 = require("./command-poll-backoff.js");
function pruneStaleCommandPolls(...args) {
    return (0, command_poll_backoff_js_1.pruneStaleCommandPolls)(...args);
}
