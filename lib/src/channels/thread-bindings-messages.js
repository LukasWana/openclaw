"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatThreadBindingDurationLabel = formatThreadBindingDurationLabel;
exports.resolveThreadBindingThreadName = resolveThreadBindingThreadName;
exports.resolveThreadBindingIntroText = resolveThreadBindingIntroText;
exports.resolveThreadBindingFarewellText = resolveThreadBindingFarewellText;
const system_message_js_1 = require("../infra/system-message.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const DEFAULT_THREAD_BINDING_FAREWELL_TEXT = "Session ended. Messages here will no longer be routed.";
function normalizeThreadBindingDurationMs(raw) {
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
        return 0;
    }
    const durationMs = Math.floor(raw);
    if (durationMs < 0) {
        return 0;
    }
    return durationMs;
}
function formatThreadBindingDurationLabel(durationMs) {
    if (durationMs <= 0) {
        return "disabled";
    }
    if (durationMs < 60000) {
        return "<1m";
    }
    const totalMinutes = Math.floor(durationMs / 60000);
    if (totalMinutes % 60 === 0) {
        return `${Math.floor(totalMinutes / 60)}h`;
    }
    return `${totalMinutes}m`;
}
function resolveThreadBindingThreadName(params) {
    const label = (0, string_coerce_js_1.normalizeOptionalString)(params.label);
    const base = label || (0, string_coerce_js_1.normalizeOptionalString)(params.agentId) || "agent";
    const raw = `🤖 ${base}`.replace(/\s+/g, " ").trim();
    return raw.slice(0, 100);
}
function resolveThreadBindingIntroText(params) {
    const label = (0, string_coerce_js_1.normalizeOptionalString)(params.label);
    const base = label || (0, string_coerce_js_1.normalizeOptionalString)(params.agentId) || "agent";
    const normalized = base.replace(/\s+/g, " ").trim().slice(0, 100) || "agent";
    const idleTimeoutMs = normalizeThreadBindingDurationMs(params.idleTimeoutMs);
    const maxAgeMs = normalizeThreadBindingDurationMs(params.maxAgeMs);
    const cwd = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionCwd);
    const details = (params.sessionDetails ?? [])
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0);
    if (cwd) {
        details.unshift(`cwd: ${cwd}`);
    }
    const lifecycle = [];
    if (idleTimeoutMs > 0) {
        lifecycle.push(`idle auto-unfocus after ${formatThreadBindingDurationLabel(idleTimeoutMs)} inactivity`);
    }
    if (maxAgeMs > 0) {
        lifecycle.push(`max age ${formatThreadBindingDurationLabel(maxAgeMs)}`);
    }
    const intro = lifecycle.length > 0
        ? `${normalized} session active (${lifecycle.join("; ")}). Messages here go directly to this session.`
        : `${normalized} session active. Messages here go directly to this session.`;
    if (details.length === 0) {
        return (0, system_message_js_1.prefixSystemMessage)(intro);
    }
    return (0, system_message_js_1.prefixSystemMessage)(`${intro}\n${details.join("\n")}`);
}
function resolveThreadBindingFarewellText(params) {
    const custom = (0, string_coerce_js_1.normalizeOptionalString)(params.farewellText);
    if (custom) {
        return (0, system_message_js_1.prefixSystemMessage)(custom);
    }
    if (params.reason === "idle-expired") {
        const label = formatThreadBindingDurationLabel(normalizeThreadBindingDurationMs(params.idleTimeoutMs));
        return (0, system_message_js_1.prefixSystemMessage)(`Session ended automatically after ${label} of inactivity. Messages here will no longer be routed.`);
    }
    if (params.reason === "max-age-expired") {
        const label = formatThreadBindingDurationLabel(normalizeThreadBindingDurationMs(params.maxAgeMs));
        return (0, system_message_js_1.prefixSystemMessage)(`Session ended automatically at max age of ${label}. Messages here will no longer be routed.`);
    }
    return (0, system_message_js_1.prefixSystemMessage)(DEFAULT_THREAD_BINDING_FAREWELL_TEXT);
}
