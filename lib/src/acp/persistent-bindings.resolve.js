"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveConfiguredAcpBindingRecord = resolveConfiguredAcpBindingRecord;
exports.resolveConfiguredAcpBindingRecordForConversation = resolveConfiguredAcpBindingRecordForConversation;
exports.resolveConfiguredAcpBindingSpecBySessionKey = resolveConfiguredAcpBindingSpecBySessionKey;
const binding_registry_js_1 = require("../channels/plugins/binding-registry.js");
const persistent_bindings_types_js_1 = require("./persistent-bindings.types.js");
function resolveConfiguredAcpBindingRecord(params) {
    const resolved = (0, binding_registry_js_1.resolveConfiguredBindingRecord)(params);
    return resolved ? (0, persistent_bindings_types_js_1.toResolvedConfiguredAcpBinding)(resolved.record) : null;
}
function resolveConfiguredAcpBindingRecordForConversation(params) {
    const resolved = (0, binding_registry_js_1.resolveConfiguredBindingRecordForConversation)(params);
    return resolved ? (0, persistent_bindings_types_js_1.toResolvedConfiguredAcpBinding)(resolved.record) : null;
}
function resolveConfiguredAcpBindingSpecBySessionKey(params) {
    const resolved = (0, binding_registry_js_1.resolveConfiguredBindingRecordBySessionKey)(params);
    return resolved ? (0, persistent_bindings_types_js_1.resolveConfiguredAcpBindingSpecFromRecord)(resolved.record) : null;
}
