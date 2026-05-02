"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logsHandlers = void 0;
const log_tail_js_1 = require("../../logging/log-tail.js");
const index_js_1 = require("../protocol/index.js");
exports.logsHandlers = {
    "logs.tail": async ({ params, respond }) => {
        if (!(0, index_js_1.validateLogsTailParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid logs.tail params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateLogsTailParams.errors)}`));
            return;
        }
        const p = params;
        try {
            const result = await (0, log_tail_js_1.readConfiguredLogTail)({
                cursor: p.cursor,
                limit: p.limit,
                maxBytes: p.maxBytes,
            });
            respond(true, result, undefined);
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, `log read failed: ${String(err)}`));
        }
    },
};
