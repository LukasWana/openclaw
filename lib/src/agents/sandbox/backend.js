"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerSandboxBackend = registerSandboxBackend;
exports.getSandboxBackendFactory = getSandboxBackendFactory;
exports.getSandboxBackendManager = getSandboxBackendManager;
exports.requireSandboxBackendFactory = requireSandboxBackendFactory;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const SANDBOX_BACKEND_FACTORIES = new Map();
function normalizeSandboxBackendId(id) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(id);
    if (!normalized) {
        throw new Error("Sandbox backend id must not be empty.");
    }
    return normalized;
}
function registerSandboxBackend(id, registration) {
    const normalizedId = normalizeSandboxBackendId(id);
    const resolved = typeof registration === "function" ? { factory: registration } : registration;
    const previous = SANDBOX_BACKEND_FACTORIES.get(normalizedId);
    SANDBOX_BACKEND_FACTORIES.set(normalizedId, resolved);
    return () => {
        if (previous) {
            SANDBOX_BACKEND_FACTORIES.set(normalizedId, previous);
            return;
        }
        SANDBOX_BACKEND_FACTORIES.delete(normalizedId);
    };
}
function getSandboxBackendFactory(id) {
    return SANDBOX_BACKEND_FACTORIES.get(normalizeSandboxBackendId(id))?.factory ?? null;
}
function getSandboxBackendManager(id) {
    return SANDBOX_BACKEND_FACTORIES.get(normalizeSandboxBackendId(id))?.manager ?? null;
}
function requireSandboxBackendFactory(id) {
    const factory = getSandboxBackendFactory(id);
    if (factory) {
        return factory;
    }
    throw new Error([
        `Sandbox backend "${id}" is not registered.`,
        "Load the plugin that provides it, or set agents.defaults.sandbox.backend=docker.",
    ].join("\n"));
}
const docker_backend_js_1 = require("./docker-backend.js");
const ssh_backend_js_1 = require("./ssh-backend.js");
registerSandboxBackend("docker", {
    factory: docker_backend_js_1.createDockerSandboxBackend,
    manager: docker_backend_js_1.dockerSandboxBackendManager,
});
registerSandboxBackend("ssh", {
    factory: ssh_backend_js_1.createSshSandboxBackend,
    manager: ssh_backend_js_1.sshSandboxBackendManager,
});
