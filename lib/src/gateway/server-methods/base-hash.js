"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveBaseHashParam = resolveBaseHashParam;
function resolveBaseHashParam(params) {
    const raw = params?.baseHash;
    if (typeof raw !== "string") {
        return null;
    }
    const trimmed = raw.trim();
    return trimmed ? trimmed : null;
}
