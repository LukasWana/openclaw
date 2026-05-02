"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listConfiguredBindingConsumers = listConfiguredBindingConsumers;
exports.resolveConfiguredBindingConsumer = resolveConfiguredBindingConsumer;
exports.registerConfiguredBindingConsumer = registerConfiguredBindingConsumer;
exports.unregisterConfiguredBindingConsumer = unregisterConfiguredBindingConsumer;
const registeredConfiguredBindingConsumers = new Map();
function listConfiguredBindingConsumers() {
    return [...registeredConfiguredBindingConsumers.values()];
}
function resolveConfiguredBindingConsumer(binding) {
    for (const consumer of listConfiguredBindingConsumers()) {
        if (consumer.supports(binding)) {
            return consumer;
        }
    }
    return null;
}
function registerConfiguredBindingConsumer(consumer) {
    const id = consumer.id.trim();
    if (!id) {
        throw new Error("Configured binding consumer id is required");
    }
    const existing = registeredConfiguredBindingConsumers.get(id);
    if (existing) {
        return;
    }
    registeredConfiguredBindingConsumers.set(id, {
        ...consumer,
        id,
    });
}
function unregisterConfiguredBindingConsumer(id) {
    registeredConfiguredBindingConsumers.delete(id.trim());
}
