"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LOCK_QUEUES = void 0;
exports.clearSessionStoreCacheForTest = clearSessionStoreCacheForTest;
exports.drainSessionStoreLockQueuesForTest = drainSessionStoreLockQueuesForTest;
exports.getSessionStoreLockQueueSizeForTest = getSessionStoreLockQueueSizeForTest;
const store_cache_js_1 = require("./store-cache.js");
exports.LOCK_QUEUES = new Map();
function clearSessionStoreCacheForTest() {
    (0, store_cache_js_1.clearSessionStoreCaches)();
    for (const queue of exports.LOCK_QUEUES.values()) {
        for (const task of queue.pending) {
            task.reject(new Error("session store queue cleared for test"));
        }
    }
    exports.LOCK_QUEUES.clear();
}
async function drainSessionStoreLockQueuesForTest() {
    while (exports.LOCK_QUEUES.size > 0) {
        const queues = [...exports.LOCK_QUEUES.values()];
        for (const queue of queues) {
            for (const task of queue.pending) {
                task.reject(new Error("session store queue cleared for test"));
            }
            queue.pending.length = 0;
        }
        const activeDrains = queues.flatMap((queue) => queue.drainPromise ? [queue.drainPromise] : []);
        if (activeDrains.length === 0) {
            exports.LOCK_QUEUES.clear();
            return;
        }
        await Promise.allSettled(activeDrains);
    }
}
function getSessionStoreLockQueueSizeForTest() {
    return exports.LOCK_QUEUES.size;
}
