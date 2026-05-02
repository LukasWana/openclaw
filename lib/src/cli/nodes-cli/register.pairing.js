"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerNodesPairingCommands = registerNodesPairingCommands;
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const table_js_1 = require("../../terminal/table.js");
const cli_utils_js_1 = require("./cli-utils.js");
const format_js_1 = require("./format.js");
const pairing_render_js_1 = require("./pairing-render.js");
const rpc_js_1 = require("./rpc.js");
function registerNodesPairingCommands(nodes) {
    (0, rpc_js_1.nodesCallOpts)(nodes
        .command("pending")
        .description("List pending pairing requests")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("pending", async () => {
            const result = await (0, rpc_js_1.callGatewayCli)("node.pair.list", opts, {});
            const { pending } = (0, format_js_1.parsePairingList)(result);
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson(pending);
                return;
            }
            if (pending.length === 0) {
                const { muted } = (0, cli_utils_js_1.getNodesTheme)();
                runtime_js_1.defaultRuntime.log(muted("No pending pairing requests."));
                return;
            }
            const { heading, warn, muted } = (0, cli_utils_js_1.getNodesTheme)();
            const tableWidth = (0, table_js_1.getTerminalTableWidth)();
            const now = Date.now();
            const rendered = (0, pairing_render_js_1.renderPendingPairingRequestsTable)({
                pending,
                now,
                tableWidth,
                theme: { heading, warn, muted },
            });
            runtime_js_1.defaultRuntime.log(rendered.heading);
            runtime_js_1.defaultRuntime.log(rendered.table);
        });
    }));
    (0, rpc_js_1.nodesCallOpts)(nodes
        .command("approve")
        .description("Approve a pending pairing request")
        .argument("<requestId>", "Pending request id")
        .action(async (requestId, opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("approve", async () => {
            const result = await (0, rpc_js_1.callGatewayCli)("node.pair.approve", opts, {
                requestId,
            });
            runtime_js_1.defaultRuntime.writeJson(result);
        });
    }));
    (0, rpc_js_1.nodesCallOpts)(nodes
        .command("reject")
        .description("Reject a pending pairing request")
        .argument("<requestId>", "Pending request id")
        .action(async (requestId, opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("reject", async () => {
            const result = await (0, rpc_js_1.callGatewayCli)("node.pair.reject", opts, {
                requestId,
            });
            runtime_js_1.defaultRuntime.writeJson(result);
        });
    }));
    (0, rpc_js_1.nodesCallOpts)(nodes
        .command("rename")
        .description("Rename a paired node (display name override)")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .requiredOption("--name <displayName>", "New display name")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("rename", async () => {
            const nodeId = await (0, rpc_js_1.resolveNodeId)(opts, (0, string_coerce_js_1.normalizeOptionalString)(opts.node) ?? "");
            const name = (0, string_coerce_js_1.normalizeOptionalString)(opts.name) ?? "";
            if (!nodeId || !name) {
                runtime_js_1.defaultRuntime.error("--node and --name required");
                runtime_js_1.defaultRuntime.exit(1);
                return;
            }
            const result = await (0, rpc_js_1.callGatewayCli)("node.rename", opts, {
                nodeId,
                displayName: name,
            });
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson(result);
                return;
            }
            const { ok } = (0, cli_utils_js_1.getNodesTheme)();
            runtime_js_1.defaultRuntime.log(ok(`node rename ok: ${nodeId} -> ${name}`));
        });
    }));
}
