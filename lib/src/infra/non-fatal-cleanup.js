"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runBestEffortCleanup = runBestEffortCleanup;
async function runBestEffortCleanup(params) {
    try {
        return await params.cleanup();
    }
    catch (error) {
        params.onError?.(error);
        return undefined;
    }
}
