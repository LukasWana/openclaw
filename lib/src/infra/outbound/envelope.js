"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildOutboundResultEnvelope = buildOutboundResultEnvelope;
const payloads_js_1 = require("./payloads.js");
const isOutboundPayloadJson = (payload) => "mediaUrl" in payload;
function buildOutboundResultEnvelope(params) {
    const hasPayloads = params.payloads !== undefined;
    const payloads = params.payloads === undefined
        ? undefined
        : params.payloads.length === 0
            ? []
            : isOutboundPayloadJson(params.payloads[0])
                ? [...params.payloads]
                : (0, payloads_js_1.normalizeOutboundPayloadsForJson)(params.payloads);
    if (params.flattenDelivery !== false && params.delivery && !params.meta && !hasPayloads) {
        return params.delivery;
    }
    return {
        ...(hasPayloads ? { payloads } : {}),
        ...(params.meta ? { meta: params.meta } : {}),
        ...(params.delivery ? { delivery: params.delivery } : {}),
    };
}
