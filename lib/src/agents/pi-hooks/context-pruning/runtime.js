"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getContextPruningRuntime = exports.setContextPruningRuntime = void 0;
const session_manager_runtime_registry_js_1 = require("../session-manager-runtime-registry.js");
// Important: this relies on Pi passing the same SessionManager object instance into
// ExtensionContext (ctx.sessionManager) that we used when calling setContextPruningRuntime.
const registry = (0, session_manager_runtime_registry_js_1.createSessionManagerRuntimeRegistry)();
exports.setContextPruningRuntime = registry.set;
exports.getContextPruningRuntime = registry.get;
