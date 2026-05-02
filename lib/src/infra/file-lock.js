"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.withFileLock = exports.resetFileLockStateForTest = exports.drainFileLockStateForTest = exports.acquireFileLock = void 0;
var file_lock_js_1 = require("../plugin-sdk/file-lock.js");
Object.defineProperty(exports, "acquireFileLock", { enumerable: true, get: function () { return file_lock_js_1.acquireFileLock; } });
Object.defineProperty(exports, "drainFileLockStateForTest", { enumerable: true, get: function () { return file_lock_js_1.drainFileLockStateForTest; } });
Object.defineProperty(exports, "resetFileLockStateForTest", { enumerable: true, get: function () { return file_lock_js_1.resetFileLockStateForTest; } });
Object.defineProperty(exports, "withFileLock", { enumerable: true, get: function () { return file_lock_js_1.withFileLock; } });
