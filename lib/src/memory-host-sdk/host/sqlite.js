"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireNodeSqlite = requireNodeSqlite;
const node_module_1 = require("node:module");
const errors_js_1 = require("../../infra/errors.js");
const warning_filter_js_1 = require("../../infra/warning-filter.js");
const require = (0, node_module_1.createRequire)(import.meta.url);
function requireNodeSqlite() {
    (0, warning_filter_js_1.installProcessWarningFilter)();
    try {
        return require("node:sqlite");
    }
    catch (err) {
        const message = (0, errors_js_1.formatErrorMessage)(err);
        // Node distributions can ship without the experimental builtin SQLite module.
        // Surface an actionable error instead of the generic "unknown builtin module".
        throw new Error(`SQLite support is unavailable in this Node runtime (missing node:sqlite). ${message}`, { cause: err });
    }
}
