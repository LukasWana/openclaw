"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveInitialCronDelivery = resolveInitialCronDelivery;
function resolveInitialCronDelivery(input) {
    if (input.delivery) {
        return input.delivery;
    }
    if (input.sessionTarget === "isolated" && input.payload.kind === "agentTurn") {
        return { mode: "announce" };
    }
    return undefined;
}
