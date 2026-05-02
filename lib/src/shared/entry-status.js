"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.evaluateEntryMetadataRequirements = evaluateEntryMetadataRequirements;
exports.evaluateEntryMetadataRequirementsForCurrentPlatform = evaluateEntryMetadataRequirementsForCurrentPlatform;
exports.evaluateEntryRequirementsForCurrentPlatform = evaluateEntryRequirementsForCurrentPlatform;
const entry_metadata_js_1 = require("./entry-metadata.js");
const requirements_js_1 = require("./requirements.js");
function evaluateEntryMetadataRequirements(params) {
    const { emoji, homepage } = (0, entry_metadata_js_1.resolveEmojiAndHomepage)({
        metadata: params.metadata,
        frontmatter: params.frontmatter,
    });
    const { required, missing, eligible, configChecks } = (0, requirements_js_1.evaluateRequirementsFromMetadataWithRemote)({
        always: params.always,
        metadata: params.metadata ?? undefined,
        hasLocalBin: params.hasLocalBin,
        localPlatform: params.localPlatform,
        remote: params.remote,
        isEnvSatisfied: params.isEnvSatisfied,
        isConfigSatisfied: params.isConfigSatisfied,
    });
    return {
        ...(emoji ? { emoji } : {}),
        ...(homepage ? { homepage } : {}),
        required,
        missing,
        requirementsSatisfied: eligible,
        configChecks,
    };
}
function evaluateEntryMetadataRequirementsForCurrentPlatform(params) {
    return evaluateEntryMetadataRequirements({
        ...params,
        localPlatform: process.platform,
    });
}
function evaluateEntryRequirementsForCurrentPlatform(params) {
    return evaluateEntryMetadataRequirementsForCurrentPlatform({
        always: params.always,
        metadata: params.entry.metadata,
        frontmatter: params.entry.frontmatter,
        hasLocalBin: params.hasLocalBin,
        remote: params.remote,
        isEnvSatisfied: params.isEnvSatisfied,
        isConfigSatisfied: params.isConfigSatisfied,
    });
}
