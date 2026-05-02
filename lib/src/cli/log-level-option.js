"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CLI_LOG_LEVEL_VALUES = void 0;
exports.parseCliLogLevelOption = parseCliLogLevelOption;
const commander_1 = require("commander");
const levels_js_1 = require("../logging/levels.js");
exports.CLI_LOG_LEVEL_VALUES = levels_js_1.ALLOWED_LOG_LEVELS.join("|");
function parseCliLogLevelOption(value) {
    const parsed = (0, levels_js_1.tryParseLogLevel)(value);
    if (!parsed) {
        throw new commander_1.InvalidArgumentError(`Invalid --log-level (use ${exports.CLI_LOG_LEVEL_VALUES})`);
    }
    return parsed;
}
