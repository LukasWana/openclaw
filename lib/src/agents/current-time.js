"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCronStyleNow = resolveCronStyleNow;
exports.appendCronStyleCurrentTimeLine = appendCronStyleCurrentTimeLine;
const date_time_js_1 = require("./date-time.js");
function resolveCronStyleNow(cfg, nowMs) {
    const userTimezone = (0, date_time_js_1.resolveUserTimezone)(cfg.agents?.defaults?.userTimezone);
    const userTimeFormat = (0, date_time_js_1.resolveUserTimeFormat)(cfg.agents?.defaults?.timeFormat);
    const formattedTime = (0, date_time_js_1.formatUserTime)(new Date(nowMs), userTimezone, userTimeFormat) ?? new Date(nowMs).toISOString();
    const utcTime = new Date(nowMs).toISOString().replace("T", " ").slice(0, 16) + " UTC";
    const timeLine = `Current time: ${formattedTime} (${userTimezone}) / ${utcTime}`;
    return { userTimezone, formattedTime, timeLine };
}
function appendCronStyleCurrentTimeLine(text, cfg, nowMs) {
    const base = text.trimEnd();
    if (!base || base.includes("Current time:")) {
        return base;
    }
    const { timeLine } = resolveCronStyleNow(cfg, nowMs);
    return `${base}\n${timeLine}`;
}
