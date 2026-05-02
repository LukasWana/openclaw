"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSecretsConfigIO = createSecretsConfigIO;
const config_js_1 = require("../config/config.js");
const silentConfigIoLogger = {
    error: () => { },
    warn: () => { },
};
function createSecretsConfigIO(params) {
    // Secrets command output is owned by the CLI command so --json stays machine-parseable.
    return (0, config_js_1.createConfigIO)({
        env: params.env,
        logger: silentConfigIoLogger,
    });
}
