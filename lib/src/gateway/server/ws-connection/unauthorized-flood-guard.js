"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UnauthorizedFloodGuard = void 0;
exports.isUnauthorizedRoleError = isUnauthorizedRoleError;
const index_js_1 = require("../../protocol/index.js");
const DEFAULT_CLOSE_AFTER = 10;
const DEFAULT_LOG_EVERY = 100;
class UnauthorizedFloodGuard {
    constructor(options) {
        this.count = 0;
        this.suppressedSinceLastLog = 0;
        this.closeAfter = Math.max(1, Math.floor(options?.closeAfter ?? DEFAULT_CLOSE_AFTER));
        this.logEvery = Math.max(1, Math.floor(options?.logEvery ?? DEFAULT_LOG_EVERY));
    }
    registerUnauthorized() {
        this.count += 1;
        const shouldClose = this.count > this.closeAfter;
        const shouldLog = this.count === 1 || this.count % this.logEvery === 0 || shouldClose;
        if (!shouldLog) {
            this.suppressedSinceLastLog += 1;
            return {
                shouldClose,
                shouldLog: false,
                count: this.count,
                suppressedSinceLastLog: 0,
            };
        }
        const suppressedSinceLastLog = this.suppressedSinceLastLog;
        this.suppressedSinceLastLog = 0;
        return {
            shouldClose,
            shouldLog: true,
            count: this.count,
            suppressedSinceLastLog,
        };
    }
    reset() {
        this.count = 0;
        this.suppressedSinceLastLog = 0;
    }
}
exports.UnauthorizedFloodGuard = UnauthorizedFloodGuard;
function isUnauthorizedRoleError(error) {
    if (!error) {
        return false;
    }
    return (error.code === index_js_1.ErrorCodes.INVALID_REQUEST &&
        typeof error.message === "string" &&
        error.message.startsWith("unauthorized role:"));
}
