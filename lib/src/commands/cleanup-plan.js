"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCleanupPlanFromDisk = resolveCleanupPlanFromDisk;
const config_js_1 = require("../config/config.js");
const cleanup_utils_js_1 = require("./cleanup-utils.js");
function resolveCleanupPlanFromDisk() {
    const cfg = (0, config_js_1.loadConfig)();
    const stateDir = (0, config_js_1.resolveStateDir)();
    const configPath = (0, config_js_1.resolveConfigPath)();
    const oauthDir = (0, config_js_1.resolveOAuthDir)();
    const plan = (0, cleanup_utils_js_1.buildCleanupPlan)({ cfg, stateDir, configPath, oauthDir });
    return { cfg, stateDir, configPath, oauthDir, ...plan };
}
