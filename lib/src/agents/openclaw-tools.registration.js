"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectPresentOpenClawTools = collectPresentOpenClawTools;
exports.isUpdatePlanToolEnabledForOpenClawTools = isUpdatePlanToolEnabledForOpenClawTools;
const execution_contract_js_1 = require("./execution-contract.js");
function collectPresentOpenClawTools(candidates) {
    return candidates.filter((tool) => tool !== null && tool !== undefined);
}
function isUpdatePlanToolEnabledForOpenClawTools(params) {
    const configured = params.config?.tools?.experimental?.planTool;
    if (configured !== undefined) {
        return configured;
    }
    return (0, execution_contract_js_1.isStrictAgenticExecutionContractActive)({
        config: params.config,
        sessionKey: params.agentSessionKey,
        agentId: params.agentId,
        provider: params.modelProvider,
        modelId: params.modelId,
    });
}
