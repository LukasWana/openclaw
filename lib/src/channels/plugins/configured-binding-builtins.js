"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureConfiguredBindingBuiltinsRegistered = ensureConfiguredBindingBuiltinsRegistered;
exports.resetConfiguredBindingBuiltinsForTesting = resetConfiguredBindingBuiltinsForTesting;
const acp_configured_binding_consumer_js_1 = require("./acp-configured-binding-consumer.js");
const configured_binding_consumers_js_1 = require("./configured-binding-consumers.js");
function ensureConfiguredBindingBuiltinsRegistered() {
    (0, configured_binding_consumers_js_1.registerConfiguredBindingConsumer)(acp_configured_binding_consumer_js_1.acpConfiguredBindingConsumer);
}
function resetConfiguredBindingBuiltinsForTesting() {
    (0, configured_binding_consumers_js_1.unregisterConfiguredBindingConsumer)(acp_configured_binding_consumer_js_1.acpConfiguredBindingConsumer.id);
}
