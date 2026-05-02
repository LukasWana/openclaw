"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectEmptyAllowlistPolicyWarningsForAccount = collectEmptyAllowlistPolicyWarningsForAccount;
const channel_capabilities_js_1 = require("../channel-capabilities.js");
const allowlist_js_1 = require("./allowlist.js");
const channel_doctor_js_1 = require("./channel-doctor.js");
function usesSenderBasedGroupAllowlist(channelName) {
    return (0, channel_capabilities_js_1.getDoctorChannelCapabilities)(channelName).warnOnEmptyGroupSenderAllowlist;
}
function allowsGroupAllowFromFallback(channelName) {
    return (0, channel_capabilities_js_1.getDoctorChannelCapabilities)(channelName).groupAllowFromFallbackToAllowFrom;
}
function collectEmptyAllowlistPolicyWarningsForAccount(params) {
    const warnings = [];
    const dmEntry = params.account.dm;
    const dm = dmEntry && typeof dmEntry === "object" && !Array.isArray(dmEntry)
        ? dmEntry
        : undefined;
    const parentDmEntry = params.parent?.dm;
    const parentDm = parentDmEntry && typeof parentDmEntry === "object" && !Array.isArray(parentDmEntry)
        ? parentDmEntry
        : undefined;
    const dmPolicy = params.account.dmPolicy ??
        dm?.policy ??
        params.parent?.dmPolicy ??
        parentDm?.policy ??
        undefined;
    const topAllowFrom = params.account.allowFrom ??
        params.parent?.allowFrom;
    const nestedAllowFrom = dm?.allowFrom;
    const parentNestedAllowFrom = parentDm?.allowFrom;
    const effectiveAllowFrom = topAllowFrom ?? nestedAllowFrom ?? parentNestedAllowFrom;
    if (dmPolicy === "allowlist" && !(0, allowlist_js_1.hasAllowFromEntries)(effectiveAllowFrom)) {
        warnings.push(`- ${params.prefix}.dmPolicy is "allowlist" but allowFrom is empty — all DMs will be blocked. Add sender IDs to ${params.prefix}.allowFrom, or run "${params.doctorFixCommand}" to auto-migrate from pairing store when entries exist.`);
    }
    const groupPolicy = params.account.groupPolicy ??
        params.parent?.groupPolicy ??
        undefined;
    if (groupPolicy !== "allowlist" || !usesSenderBasedGroupAllowlist(params.channelName)) {
        return warnings;
    }
    if (params.channelName &&
        (0, channel_doctor_js_1.shouldSkipChannelDoctorDefaultEmptyGroupAllowlistWarning)({
            account: params.account,
            channelName: params.channelName,
            dmPolicy,
            effectiveAllowFrom,
            parent: params.parent,
            prefix: params.prefix,
        })) {
        return warnings;
    }
    const rawGroupAllowFrom = params.account.groupAllowFrom ??
        params.parent?.groupAllowFrom;
    // Match runtime semantics: resolveGroupAllowFromSources treats empty arrays as
    // unset and falls back to allowFrom.
    const groupAllowFrom = (0, allowlist_js_1.hasAllowFromEntries)(rawGroupAllowFrom) ? rawGroupAllowFrom : undefined;
    const fallbackToAllowFrom = allowsGroupAllowFromFallback(params.channelName);
    const effectiveGroupAllowFrom = groupAllowFrom ?? (fallbackToAllowFrom ? effectiveAllowFrom : undefined);
    if ((0, allowlist_js_1.hasAllowFromEntries)(effectiveGroupAllowFrom)) {
        return warnings;
    }
    if (fallbackToAllowFrom) {
        warnings.push(`- ${params.prefix}.groupPolicy is "allowlist" but groupAllowFrom (and allowFrom) is empty — all group messages will be silently dropped. Add sender IDs to ${params.prefix}.groupAllowFrom or ${params.prefix}.allowFrom, or set groupPolicy to "open".`);
    }
    else {
        warnings.push(`- ${params.prefix}.groupPolicy is "allowlist" but groupAllowFrom is empty — this channel does not fall back to allowFrom, so all group messages will be silently dropped. Add sender IDs to ${params.prefix}.groupAllowFrom, or set groupPolicy to "open".`);
    }
    return warnings;
}
