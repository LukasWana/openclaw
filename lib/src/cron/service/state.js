"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createCronServiceState = createCronServiceState;
function createCronServiceState(deps) {
    return {
        deps: { ...deps, nowMs: deps.nowMs ?? (() => Date.now()) },
        store: null,
        timer: null,
        running: false,
        op: Promise.resolve(),
        warnedDisabled: false,
        storeLoadedAtMs: null,
        storeFileMtimeMs: null,
    };
}
