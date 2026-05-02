"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRestartIterationHook = createRestartIterationHook;
/**
 * Returns an iteration hook for in-process restart loops.
 * The first call is considered initial startup and does nothing.
 * Each subsequent call represents a restart iteration and invokes `onRestart`.
 */
function createRestartIterationHook(onRestart) {
    let isFirstIteration = true;
    return () => {
        if (isFirstIteration) {
            isFirstIteration = false;
            return false;
        }
        onRestart();
        return true;
    };
}
