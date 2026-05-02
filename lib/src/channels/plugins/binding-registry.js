"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.primeConfiguredBindingRegistry = primeConfiguredBindingRegistry;
exports.resolveConfiguredBindingRecord = resolveConfiguredBindingRecord;
exports.resolveConfiguredBindingRecordForConversation = resolveConfiguredBindingRecordForConversation;
exports.resolveConfiguredBinding = resolveConfiguredBinding;
exports.resolveConfiguredBindingRecordBySessionKey = resolveConfiguredBindingRecordBySessionKey;
const configured_binding_builtins_js_1 = require("./configured-binding-builtins.js");
const configured_binding_registry_js_1 = require("./configured-binding-registry.js");
// Thin public wrapper around the configured-binding registry. Runtime plugin
// conversation bindings use a separate approval-driven path in src/plugins/.
function primeConfiguredBindingRegistry(...args) {
    (0, configured_binding_builtins_js_1.ensureConfiguredBindingBuiltinsRegistered)();
    return (0, configured_binding_registry_js_1.primeConfiguredBindingRegistry)(...args);
}
function resolveConfiguredBindingRecord(...args) {
    (0, configured_binding_builtins_js_1.ensureConfiguredBindingBuiltinsRegistered)();
    return (0, configured_binding_registry_js_1.resolveConfiguredBindingRecord)(...args);
}
function resolveConfiguredBindingRecordForConversation(...args) {
    (0, configured_binding_builtins_js_1.ensureConfiguredBindingBuiltinsRegistered)();
    return (0, configured_binding_registry_js_1.resolveConfiguredBindingRecordForConversation)(...args);
}
function resolveConfiguredBinding(...args) {
    (0, configured_binding_builtins_js_1.ensureConfiguredBindingBuiltinsRegistered)();
    return (0, configured_binding_registry_js_1.resolveConfiguredBinding)(...args);
}
function resolveConfiguredBindingRecordBySessionKey(...args) {
    (0, configured_binding_builtins_js_1.ensureConfiguredBindingBuiltinsRegistered)();
    return (0, configured_binding_registry_js_1.resolveConfiguredBindingRecordBySessionKey)(...args);
}
