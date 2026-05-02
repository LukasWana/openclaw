"use strict";
/**
 * Formatting utilities for sandbox CLI output
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatStatus = formatStatus;
exports.formatSimpleStatus = formatSimpleStatus;
exports.formatImageMatch = formatImageMatch;
exports.countRunning = countRunning;
exports.countMismatches = countMismatches;
function formatStatus(running) {
    return running ? "🟢 running" : "⚫ stopped";
}
function formatSimpleStatus(running) {
    return running ? "running" : "stopped";
}
function formatImageMatch(matches) {
    return matches ? "✓" : "⚠️  mismatch";
}
function countRunning(items) {
    return items.filter((item) => item.running).length;
}
function countMismatches(items) {
    return items.filter((item) => !item.imageMatch).length;
}
