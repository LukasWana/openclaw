"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveChannelExposure = resolveChannelExposure;
exports.isChannelVisibleInConfiguredLists = isChannelVisibleInConfiguredLists;
exports.isChannelVisibleInSetup = isChannelVisibleInSetup;
exports.isChannelVisibleInDocs = isChannelVisibleInDocs;
function resolveChannelExposure(meta) {
    return {
        configured: meta.exposure?.configured ?? meta.showConfigured ?? true,
        setup: meta.exposure?.setup ?? meta.showInSetup ?? true,
        docs: meta.exposure?.docs ?? true,
    };
}
function isChannelVisibleInConfiguredLists(meta) {
    return resolveChannelExposure(meta).configured;
}
function isChannelVisibleInSetup(meta) {
    return resolveChannelExposure(meta).setup;
}
function isChannelVisibleInDocs(meta) {
    return resolveChannelExposure(meta).docs;
}
