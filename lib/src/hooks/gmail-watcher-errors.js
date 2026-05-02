"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isAddressInUseError = isAddressInUseError;
const ADDRESS_IN_USE_RE = /address already in use|EADDRINUSE/i;
function isAddressInUseError(line) {
    return ADDRESS_IN_USE_RE.test(line);
}
