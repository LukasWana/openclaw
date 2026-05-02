"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyDeferredFollowupToolDescriptions = applyDeferredFollowupToolDescriptions;
const bash_tools_descriptions_js_1 = require("./bash-tools.descriptions.js");
function applyDeferredFollowupToolDescriptions(tools, params) {
    const hasCronTool = tools.some((tool) => tool.name === "cron");
    return tools.map((tool) => {
        if (tool.name === "exec") {
            return {
                ...tool,
                description: (0, bash_tools_descriptions_js_1.describeExecTool)({ agentId: params?.agentId, hasCronTool }),
            };
        }
        if (tool.name === "process") {
            return {
                ...tool,
                description: (0, bash_tools_descriptions_js_1.describeProcessTool)({ hasCronTool }),
            };
        }
        return tool;
    });
}
