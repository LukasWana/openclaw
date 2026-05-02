"use strict";
// Shared error graph/format helpers without the full infra-runtime surface.
Object.defineProperty(exports, "__esModule", { value: true });
exports.isApprovalNotFoundError = exports.readErrorName = exports.formatUncaughtError = exports.formatErrorMessage = exports.extractErrorCode = exports.collectErrorGraphCandidates = exports.RequestScopedSubagentRuntimeError = exports.SUBAGENT_RUNTIME_REQUEST_SCOPE_ERROR_MESSAGE = exports.SUBAGENT_RUNTIME_REQUEST_SCOPE_ERROR_CODE = void 0;
exports.SUBAGENT_RUNTIME_REQUEST_SCOPE_ERROR_CODE = "OPENCLAW_SUBAGENT_RUNTIME_REQUEST_SCOPE";
exports.SUBAGENT_RUNTIME_REQUEST_SCOPE_ERROR_MESSAGE = "Plugin runtime subagent methods are only available during a gateway request.";
class RequestScopedSubagentRuntimeError extends Error {
    constructor(message = exports.SUBAGENT_RUNTIME_REQUEST_SCOPE_ERROR_MESSAGE) {
        super(message);
        this.code = exports.SUBAGENT_RUNTIME_REQUEST_SCOPE_ERROR_CODE;
        this.name = "RequestScopedSubagentRuntimeError";
    }
}
exports.RequestScopedSubagentRuntimeError = RequestScopedSubagentRuntimeError;
var errors_js_1 = require("../infra/errors.js");
Object.defineProperty(exports, "collectErrorGraphCandidates", { enumerable: true, get: function () { return errors_js_1.collectErrorGraphCandidates; } });
Object.defineProperty(exports, "extractErrorCode", { enumerable: true, get: function () { return errors_js_1.extractErrorCode; } });
Object.defineProperty(exports, "formatErrorMessage", { enumerable: true, get: function () { return errors_js_1.formatErrorMessage; } });
Object.defineProperty(exports, "formatUncaughtError", { enumerable: true, get: function () { return errors_js_1.formatUncaughtError; } });
Object.defineProperty(exports, "readErrorName", { enumerable: true, get: function () { return errors_js_1.readErrorName; } });
var approval_errors_ts_1 = require("../infra/approval-errors.ts");
Object.defineProperty(exports, "isApprovalNotFoundError", { enumerable: true, get: function () { return approval_errors_ts_1.isApprovalNotFoundError; } });
