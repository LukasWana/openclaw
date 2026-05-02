"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.describeApprovalDeliveryDestination = describeApprovalDeliveryDestination;
exports.resolveApprovalRoutedElsewhereNoticeText = resolveApprovalRoutedElsewhereNoticeText;
function formatHumanList(values) {
    if (values.length === 0) {
        return "";
    }
    if (values.length === 1) {
        return values[0];
    }
    if (values.length === 2) {
        return `${values[0]} or ${values[1]}`;
    }
    return `${values.slice(0, -1).join(", ")}, or ${values.at(-1)}`;
}
function describeApprovalDeliveryDestination(params) {
    const surfaces = new Set(params.deliveredTargets.map((target) => target.surface));
    return surfaces.size === 1 && surfaces.has("approver-dm")
        ? `${params.channelLabel} DMs`
        : params.channelLabel;
}
function resolveApprovalRoutedElsewhereNoticeText(destinations) {
    const uniqueDestinations = Array.from(new Set(destinations.map((value) => value.trim()))).filter(Boolean);
    if (uniqueDestinations.length === 0) {
        return null;
    }
    return `Approval required. I sent the approval request to ${formatHumanList(uniqueDestinations.toSorted((a, b) => a.localeCompare(b)))}, not this chat.`;
}
