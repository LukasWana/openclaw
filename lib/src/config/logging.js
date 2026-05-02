"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatConfigPath = formatConfigPath;
exports.logConfigUpdated = logConfigUpdated;
const utils_js_1 = require("../utils.js");
const io_js_1 = require("./io.js");
function formatConfigPath(path = (0, io_js_1.createConfigIO)().configPath) {
    return (0, utils_js_1.displayPath)(path);
}
function logConfigUpdated(runtime, opts = {}) {
    const path = formatConfigPath(opts.path ?? (0, io_js_1.createConfigIO)().configPath);
    const suffix = opts.suffix ? ` ${opts.suffix}` : "";
    runtime.log(`Updated ${path}${suffix}`);
}
