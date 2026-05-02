"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.callGatewayCli = exports.nodesCallOpts = void 0;
exports.buildNodeInvokeParams = buildNodeInvokeParams;
exports.unauthorizedHintForMessage = unauthorizedHintForMessage;
exports.resolveNodeId = resolveNodeId;
exports.resolveNode = resolveNode;
const node_crypto_1 = require("node:crypto");
const node_resolve_js_1 = require("../../shared/node-resolve.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const format_js_1 = require("./format.js");
let nodesCliRpcRuntimePromise;
async function loadNodesCliRpcRuntime() {
    nodesCliRpcRuntimePromise ?? (nodesCliRpcRuntimePromise = Promise.resolve().then(() => __importStar(require("./rpc.runtime.js"))));
    return nodesCliRpcRuntimePromise;
}
const nodesCallOpts = (cmd, defaults) => cmd
    .option("--url <url>", "Gateway WebSocket URL (defaults to gateway.remote.url when configured)")
    .option("--token <token>", "Gateway token (if required)")
    .option("--timeout <ms>", "Timeout in ms", String(defaults?.timeoutMs ?? 10000))
    .option("--json", "Output JSON", false);
exports.nodesCallOpts = nodesCallOpts;
const callGatewayCli = async (method, opts, params, callOpts) => {
    const runtime = await loadNodesCliRpcRuntime();
    return await runtime.callGatewayCliRuntime(method, opts, params, callOpts);
};
exports.callGatewayCli = callGatewayCli;
function buildNodeInvokeParams(params) {
    const invokeParams = {
        nodeId: params.nodeId,
        command: params.command,
        params: params.params,
        idempotencyKey: params.idempotencyKey ?? (0, node_crypto_1.randomUUID)(),
    };
    if (typeof params.timeoutMs === "number" && Number.isFinite(params.timeoutMs)) {
        invokeParams.timeoutMs = params.timeoutMs;
    }
    return invokeParams;
}
function unauthorizedHintForMessage(message) {
    const haystack = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(message);
    if (haystack.includes("unauthorizedclient") ||
        haystack.includes("bridge client is not authorized") ||
        haystack.includes("unsigned bridge clients are not allowed")) {
        return [
            "peekaboo bridge rejected the client.",
            "sign the peekaboo CLI (TeamID Y5PE65HELJ) or launch the host with",
            "PEEKABOO_ALLOW_UNSIGNED_SOCKET_CLIENTS=1 for local dev.",
        ].join(" ");
    }
    return null;
}
async function resolveNodeId(opts, query) {
    return (await resolveNode(opts, query)).nodeId;
}
async function resolveNode(opts, query) {
    let nodes = [];
    try {
        const res = await (0, exports.callGatewayCli)("node.list", opts, {});
        nodes = (0, format_js_1.parseNodeList)(res);
    }
    catch {
        const res = await (0, exports.callGatewayCli)("node.pair.list", opts, {});
        const { paired } = (0, format_js_1.parsePairingList)(res);
        nodes = paired.map((n) => ({
            nodeId: n.nodeId,
            displayName: n.displayName,
            platform: n.platform,
            version: n.version,
            remoteIp: n.remoteIp,
        }));
    }
    return (0, node_resolve_js_1.resolveNodeFromNodeList)(nodes, query);
}
