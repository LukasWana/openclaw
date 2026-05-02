"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.appendUsageLine = exports.formatResponseUsageLine = void 0;
const usage_format_js_1 = require("../../utils/usage-format.js");
const formatResponseUsageLine = (params) => {
    const usage = params.usage;
    if (!usage) {
        return null;
    }
    const input = usage.input;
    const output = usage.output;
    if (typeof input !== "number" && typeof output !== "number") {
        return null;
    }
    const inputLabel = typeof input === "number" ? (0, usage_format_js_1.formatTokenCount)(input) : "?";
    const outputLabel = typeof output === "number" ? (0, usage_format_js_1.formatTokenCount)(output) : "?";
    const cacheRead = typeof usage.cacheRead === "number" ? usage.cacheRead : undefined;
    const cacheWrite = typeof usage.cacheWrite === "number" ? usage.cacheWrite : undefined;
    const cost = params.showCost && typeof input === "number" && typeof output === "number"
        ? (0, usage_format_js_1.estimateUsageCost)({
            usage: {
                input,
                output,
                cacheRead: usage.cacheRead,
                cacheWrite: usage.cacheWrite,
            },
            cost: params.costConfig,
        })
        : undefined;
    const costLabel = params.showCost ? (0, usage_format_js_1.formatUsd)(cost) : undefined;
    const cacheSuffix = (typeof cacheRead === "number" && cacheRead > 0) ||
        (typeof cacheWrite === "number" && cacheWrite > 0)
        ? ` · cache ${(0, usage_format_js_1.formatTokenCount)(cacheRead ?? 0)} cached / ${(0, usage_format_js_1.formatTokenCount)(cacheWrite ?? 0)} new`
        : "";
    const suffix = costLabel ? ` · est ${costLabel}` : "";
    return `Usage: ${inputLabel} in / ${outputLabel} out${cacheSuffix}${suffix}`;
};
exports.formatResponseUsageLine = formatResponseUsageLine;
const appendUsageLine = (payloads, line) => {
    let index = -1;
    for (let i = payloads.length - 1; i >= 0; i -= 1) {
        if (payloads[i]?.text) {
            index = i;
            break;
        }
    }
    if (index === -1) {
        return [...payloads, { text: line }];
    }
    const existing = payloads[index];
    const existingText = existing.text ?? "";
    const separator = existingText.endsWith("\n") ? "" : "\n";
    const next = {
        ...existing,
        text: `${existingText}${separator}${line}`,
    };
    const updated = payloads.slice();
    updated[index] = next;
    return updated;
};
exports.appendUsageLine = appendUsageLine;
