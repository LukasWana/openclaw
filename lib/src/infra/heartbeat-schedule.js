"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveHeartbeatPhaseMs = resolveHeartbeatPhaseMs;
exports.computeNextHeartbeatPhaseDueMs = computeNextHeartbeatPhaseDueMs;
exports.resolveNextHeartbeatDueMs = resolveNextHeartbeatDueMs;
const node_crypto_1 = require("node:crypto");
function normalizeModulo(value, divisor) {
    return ((value % divisor) + divisor) % divisor;
}
function resolveHeartbeatPhaseMs(params) {
    const intervalMs = Math.max(1, Math.floor(params.intervalMs));
    const digest = (0, node_crypto_1.createHash)("sha256").update(`${params.schedulerSeed}:${params.agentId}`).digest();
    return digest.readUInt32BE(0) % intervalMs;
}
function computeNextHeartbeatPhaseDueMs(params) {
    const intervalMs = Math.max(1, Math.floor(params.intervalMs));
    const nowMs = Math.floor(params.nowMs);
    const phaseMs = normalizeModulo(Math.floor(params.phaseMs), intervalMs);
    const cyclePositionMs = normalizeModulo(nowMs, intervalMs);
    let deltaMs = normalizeModulo(phaseMs - cyclePositionMs, intervalMs);
    if (deltaMs === 0) {
        deltaMs = intervalMs;
    }
    return nowMs + deltaMs;
}
function resolveNextHeartbeatDueMs(params) {
    const intervalMs = Math.max(1, Math.floor(params.intervalMs));
    const phaseMs = normalizeModulo(Math.floor(params.phaseMs), intervalMs);
    const prev = params.prev;
    if (prev &&
        prev.intervalMs === intervalMs &&
        prev.phaseMs === phaseMs &&
        prev.nextDueMs > params.nowMs) {
        return prev.nextDueMs;
    }
    return computeNextHeartbeatPhaseDueMs({
        nowMs: params.nowMs,
        intervalMs,
        phaseMs,
    });
}
