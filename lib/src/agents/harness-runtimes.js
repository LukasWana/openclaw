"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectConfiguredAgentHarnessRuntimes = collectConfiguredAgentHarnessRuntimes;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
function collectConfiguredAgentHarnessRuntimes(config, env) {
    const runtimes = new Set();
    const pushRuntime = (value) => {
        if (typeof value !== "string") {
            return;
        }
        const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
        if (!normalized || normalized === "auto" || normalized === "pi") {
            return;
        }
        runtimes.add(normalized);
    };
    pushRuntime(config.agents?.defaults?.embeddedHarness?.runtime);
    if (Array.isArray(config.agents?.list)) {
        for (const agent of config.agents.list) {
            if (!(0, utils_js_1.isRecord)(agent)) {
                continue;
            }
            pushRuntime(agent.embeddedHarness?.runtime);
        }
    }
    pushRuntime(env.OPENCLAW_AGENT_RUNTIME);
    return [...runtimes].toSorted((left, right) => left.localeCompare(right));
}
