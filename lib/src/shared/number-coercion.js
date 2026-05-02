"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.asFiniteNumber = asFiniteNumber;
function asFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
