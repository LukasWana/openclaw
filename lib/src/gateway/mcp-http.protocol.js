"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MCP_LOOPBACK_SUPPORTED_PROTOCOL_VERSIONS = exports.MCP_LOOPBACK_SERVER_VERSION = exports.MCP_LOOPBACK_SERVER_NAME = void 0;
exports.jsonRpcResult = jsonRpcResult;
exports.jsonRpcError = jsonRpcError;
exports.MCP_LOOPBACK_SERVER_NAME = "openclaw";
exports.MCP_LOOPBACK_SERVER_VERSION = "0.1.0";
exports.MCP_LOOPBACK_SUPPORTED_PROTOCOL_VERSIONS = ["2025-03-26", "2024-11-05"];
function jsonRpcResult(id, result) {
    return { jsonrpc: "2.0", id: id ?? null, result };
}
function jsonRpcError(id, code, message) {
    return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}
