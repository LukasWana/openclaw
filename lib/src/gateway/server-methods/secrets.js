"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSecretsHandlers = createSecretsHandlers;
const target_registry_js_1 = require("../../secrets/target-registry.js");
const index_js_1 = require("../protocol/index.js");
function invalidSecretsResolveField(errors) {
    for (const issue of errors ?? []) {
        if (issue.instancePath === "/commandName" ||
            (issue.instancePath === "" &&
                String(issue.params?.missingProperty) === "commandName")) {
            return "commandName";
        }
    }
    return "targetIds";
}
function createSecretsHandlers(params) {
    return {
        "secrets.reload": async ({ respond }) => {
            try {
                const result = await params.reloadSecrets();
                respond(true, { ok: true, warningCount: result.warningCount });
            }
            catch (err) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, String(err)));
            }
        },
        "secrets.resolve": async ({ params: requestParams, respond }) => {
            if (!(0, index_js_1.validateSecretsResolveParams)(requestParams)) {
                const field = invalidSecretsResolveField(index_js_1.validateSecretsResolveParams.errors);
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid secrets.resolve params: ${field}`));
                return;
            }
            const commandName = requestParams.commandName.trim();
            if (!commandName) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "invalid secrets.resolve params: commandName"));
                return;
            }
            const targetIds = requestParams.targetIds
                .map((entry) => entry.trim())
                .filter((entry) => entry.length > 0);
            for (const targetId of targetIds) {
                if (!(0, target_registry_js_1.isKnownSecretTargetId)(targetId)) {
                    respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid secrets.resolve params: unknown target id "${String(targetId)}"`));
                    return;
                }
            }
            try {
                const result = await params.resolveSecrets({
                    commandName,
                    targetIds,
                });
                const payload = {
                    ok: true,
                    assignments: result.assignments,
                    diagnostics: result.diagnostics,
                    inactiveRefPaths: result.inactiveRefPaths,
                };
                if (!(0, index_js_1.validateSecretsResolveResult)(payload)) {
                    throw new Error("secrets.resolve returned invalid payload.");
                }
                respond(true, payload);
            }
            catch (err) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, String(err)));
            }
        },
    };
}
