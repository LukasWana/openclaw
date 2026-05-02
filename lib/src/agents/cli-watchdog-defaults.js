"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CLI_RESUME_WATCHDOG_DEFAULTS = exports.CLI_FRESH_WATCHDOG_DEFAULTS = exports.CLI_WATCHDOG_MIN_TIMEOUT_MS = void 0;
exports.CLI_WATCHDOG_MIN_TIMEOUT_MS = 1000;
exports.CLI_FRESH_WATCHDOG_DEFAULTS = {
    noOutputTimeoutRatio: 0.8,
    minMs: 180000,
    maxMs: 600000,
};
exports.CLI_RESUME_WATCHDOG_DEFAULTS = {
    noOutputTimeoutRatio: 0.3,
    minMs: 60000,
    maxMs: 180000,
};
