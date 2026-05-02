"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveNodeIdFromNodeList = resolveNodeIdFromNodeList;
exports.resolveNodeFromNodeList = resolveNodeFromNodeList;
const node_match_js_1 = require("./node-match.js");
const string_coerce_js_1 = require("./string-coerce.js");
function resolveNodeIdFromNodeList(nodes, query, options = {}) {
    const q = (0, string_coerce_js_1.normalizeOptionalString)(query) ?? "";
    if (!q) {
        if (options.allowDefault === true && options.pickDefaultNode) {
            const picked = options.pickDefaultNode(nodes);
            if (picked) {
                return picked.nodeId;
            }
        }
        throw new Error("node required");
    }
    return (0, node_match_js_1.resolveNodeIdFromCandidates)(nodes, q);
}
function resolveNodeFromNodeList(nodes, query, options = {}) {
    const nodeId = resolveNodeIdFromNodeList(nodes, query, options);
    return nodes.find((node) => node.nodeId === nodeId) ?? { nodeId };
}
