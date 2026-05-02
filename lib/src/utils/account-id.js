"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeAccountId = normalizeAccountId;
const account_id_js_1 = require("../routing/account-id.js");
function normalizeAccountId(value) {
    return (0, account_id_js_1.normalizeOptionalAccountId)(value);
}
