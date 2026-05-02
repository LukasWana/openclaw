"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractBatchErrorMessage = extractBatchErrorMessage;
exports.formatUnavailableBatchError = formatUnavailableBatchError;
const errors_js_1 = require("../../infra/errors.js");
function getResponseErrorMessage(line) {
    const body = line?.response?.body;
    if (typeof body === "string") {
        return body || undefined;
    }
    if (!body || typeof body !== "object") {
        return undefined;
    }
    return typeof body.error?.message === "string" ? body.error.message : undefined;
}
function extractBatchErrorMessage(lines) {
    const first = lines.find((line) => line.error?.message || getResponseErrorMessage(line));
    return first?.error?.message ?? getResponseErrorMessage(first);
}
function formatUnavailableBatchError(err) {
    const message = (0, errors_js_1.formatErrorMessage)(err);
    return message ? `error file unavailable: ${message}` : undefined;
}
