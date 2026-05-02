"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyLinkUnderstanding = applyLinkUnderstanding;
const inbound_context_js_1 = require("../auto-reply/reply/inbound-context.js");
const format_js_1 = require("./format.js");
const runner_js_1 = require("./runner.js");
async function applyLinkUnderstanding(params) {
    const result = await (0, runner_js_1.runLinkUnderstanding)({
        cfg: params.cfg,
        ctx: params.ctx,
    });
    if (result.outputs.length === 0) {
        return result;
    }
    params.ctx.LinkUnderstanding = [...(params.ctx.LinkUnderstanding ?? []), ...result.outputs];
    params.ctx.Body = (0, format_js_1.formatLinkUnderstandingBody)({
        body: params.ctx.Body,
        outputs: result.outputs,
    });
    (0, inbound_context_js_1.finalizeInboundContext)(params.ctx, {
        forceBodyForAgent: true,
        forceBodyForCommands: true,
    });
    return result;
}
