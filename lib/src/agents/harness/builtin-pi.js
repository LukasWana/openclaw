"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPiAgentHarness = createPiAgentHarness;
const attempt_js_1 = require("../pi-embedded-runner/run/attempt.js");
function createPiAgentHarness() {
    return {
        id: "pi",
        label: "PI embedded agent",
        supports: () => ({ supported: true, priority: 0 }),
        runAttempt: attempt_js_1.runEmbeddedAttempt,
    };
}
