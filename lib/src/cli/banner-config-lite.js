"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseTaglineMode = parseTaglineMode;
exports.readCliBannerTaglineMode = readCliBannerTaglineMode;
const config_js_1 = require("../config/config.js");
function parseTaglineMode(value) {
    if (value === "random" || value === "default" || value === "off") {
        return value;
    }
    return undefined;
}
function readCliBannerTaglineMode(env = process.env) {
    try {
        const parsed = (0, config_js_1.createConfigIO)({ env }).loadConfig();
        return parseTaglineMode(parsed.cli?.banner?.taglineMode);
    }
    catch {
        return undefined;
    }
}
