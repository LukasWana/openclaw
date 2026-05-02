"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WizardCancelledError = void 0;
class WizardCancelledError extends Error {
    constructor(message = "wizard cancelled") {
        super(message);
        this.name = "WizardCancelledError";
    }
}
exports.WizardCancelledError = WizardCancelledError;
