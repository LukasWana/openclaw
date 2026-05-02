"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCommandGroupEntries = resolveCommandGroupEntries;
exports.buildCommandGroupEntries = buildCommandGroupEntries;
exports.defineImportedCommandGroupSpec = defineImportedCommandGroupSpec;
exports.defineImportedCommandGroupSpecs = defineImportedCommandGroupSpecs;
exports.defineImportedProgramCommandGroupSpec = defineImportedProgramCommandGroupSpec;
exports.defineImportedProgramCommandGroupSpecs = defineImportedProgramCommandGroupSpecs;
function buildDescriptorIndex(descriptors) {
    return new Map(descriptors.map((descriptor) => [descriptor.name, descriptor]));
}
function resolveCommandGroupEntries(descriptors, specs) {
    const descriptorsByName = buildDescriptorIndex(descriptors);
    return specs.map((spec) => ({
        placeholders: spec.commandNames.map((name) => {
            const descriptor = descriptorsByName.get(name);
            if (!descriptor) {
                throw new Error(`Unknown command descriptor: ${name}`);
            }
            return descriptor;
        }),
        register: spec.register,
    }));
}
function buildCommandGroupEntries(descriptors, specs, mapRegister) {
    return resolveCommandGroupEntries(descriptors, specs).map((entry) => ({
        placeholders: entry.placeholders,
        register: mapRegister(entry.register),
    }));
}
function defineImportedCommandGroupSpec(commandNames, loadModule, register) {
    return {
        commandNames,
        register: async (args) => {
            const module = await loadModule();
            await register(module, args);
        },
    };
}
function defineImportedCommandGroupSpecs(definitions) {
    return definitions.map((definition) => defineImportedCommandGroupSpec(definition.commandNames, definition.loadModule, definition.register));
}
function defineImportedProgramCommandGroupSpec(definition) {
    return defineImportedCommandGroupSpec(definition.commandNames, definition.loadModule, (module, program) => module[definition.exportName](program));
}
function defineImportedProgramCommandGroupSpecs(definitions) {
    return definitions.map((definition) => ({
        commandNames: definition.commandNames,
        register: async (program) => {
            const module = await definition.loadModule();
            const register = module[definition.exportName];
            if (typeof register !== "function") {
                throw new Error(`Missing program command registrar: ${definition.exportName}`);
            }
            await register(program);
        },
    }));
}
