"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assertValidParams = assertValidParams;
const index_js_1 = require("../protocol/index.js");
function assertValidParams(params, validate, method, respond) {
    if (validate(params)) {
        return true;
    }
    respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid ${method} params: ${(0, index_js_1.formatValidationErrors)(validate.errors)}`));
    return false;
}
