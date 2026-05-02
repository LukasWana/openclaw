"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isRouteBinding = isRouteBinding;
exports.isAcpBinding = isAcpBinding;
exports.listConfiguredBindings = listConfiguredBindings;
exports.listRouteBindings = listRouteBindings;
exports.listAcpBindings = listAcpBindings;
function normalizeBindingType(binding) {
    return binding.type === "acp" ? "acp" : "route";
}
function isRouteBinding(binding) {
    return normalizeBindingType(binding) === "route";
}
function isAcpBinding(binding) {
    return normalizeBindingType(binding) === "acp";
}
function listConfiguredBindings(cfg) {
    return Array.isArray(cfg.bindings) ? cfg.bindings : [];
}
function listRouteBindings(cfg) {
    return listConfiguredBindings(cfg).filter(isRouteBinding);
}
function listAcpBindings(cfg) {
    return listConfiguredBindings(cfg).filter(isAcpBinding);
}
