"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasLegacyDeliveryHints = hasLegacyDeliveryHints;
exports.buildDeliveryFromLegacyPayload = buildDeliveryFromLegacyPayload;
exports.buildDeliveryPatchFromLegacyPayload = buildDeliveryPatchFromLegacyPayload;
exports.mergeLegacyDeliveryInto = mergeLegacyDeliveryInto;
exports.normalizeLegacyDeliveryInput = normalizeLegacyDeliveryInput;
exports.stripLegacyDeliveryFields = stripLegacyDeliveryFields;
const zod_1 = require("zod");
const delivery_field_schemas_js_1 = require("../cron/delivery-field-schemas.js");
function parseLegacyDeliveryHintsInput(payload) {
    return {
        deliver: (0, delivery_field_schemas_js_1.parseOptionalField)(zod_1.z.boolean(), payload.deliver),
        bestEffortDeliver: (0, delivery_field_schemas_js_1.parseOptionalField)(zod_1.z.boolean(), payload.bestEffortDeliver),
        channel: (0, delivery_field_schemas_js_1.parseOptionalField)(delivery_field_schemas_js_1.LowercaseNonEmptyStringFieldSchema, payload.channel),
        provider: (0, delivery_field_schemas_js_1.parseOptionalField)(delivery_field_schemas_js_1.LowercaseNonEmptyStringFieldSchema, payload.provider),
        to: (0, delivery_field_schemas_js_1.parseOptionalField)(delivery_field_schemas_js_1.TrimmedNonEmptyStringFieldSchema, payload.to),
        threadId: (0, delivery_field_schemas_js_1.parseOptionalField)(delivery_field_schemas_js_1.DeliveryThreadIdFieldSchema.transform((value) => String(value)), payload.threadId),
    };
}
function hasLegacyDeliveryHints(payload) {
    const hints = parseLegacyDeliveryHintsInput(payload);
    return (hints.deliver !== undefined ||
        hints.bestEffortDeliver !== undefined ||
        hints.channel !== undefined ||
        hints.provider !== undefined ||
        hints.to !== undefined ||
        hints.threadId !== undefined);
}
function buildDeliveryFromLegacyPayload(payload) {
    const hints = parseLegacyDeliveryHintsInput(payload);
    const mode = hints.deliver === false ? "none" : "announce";
    const next = { mode };
    if (hints.channel ?? hints.provider) {
        next.channel = hints.channel ?? hints.provider;
    }
    if (hints.to) {
        next.to = hints.to;
    }
    if (hints.threadId) {
        next.threadId = hints.threadId;
    }
    if (hints.bestEffortDeliver !== undefined) {
        next.bestEffort = hints.bestEffortDeliver;
    }
    return next;
}
function buildDeliveryPatchFromLegacyPayload(payload) {
    const hints = parseLegacyDeliveryHintsInput(payload);
    const next = {};
    let hasPatch = false;
    if (hints.deliver === false) {
        next.mode = "none";
        hasPatch = true;
    }
    else if (hints.deliver === true ||
        hints.channel ||
        hints.provider ||
        hints.to ||
        hints.threadId ||
        hints.bestEffortDeliver !== undefined) {
        next.mode = "announce";
        hasPatch = true;
    }
    if (hints.channel ?? hints.provider) {
        next.channel = hints.channel ?? hints.provider;
        hasPatch = true;
    }
    if (hints.to) {
        next.to = hints.to;
        hasPatch = true;
    }
    if (hints.threadId) {
        next.threadId = hints.threadId;
        hasPatch = true;
    }
    if (hints.bestEffortDeliver !== undefined) {
        next.bestEffort = hints.bestEffortDeliver;
        hasPatch = true;
    }
    return hasPatch ? next : null;
}
function mergeLegacyDeliveryInto(delivery, payload) {
    const patch = buildDeliveryPatchFromLegacyPayload(payload);
    if (!patch) {
        return { delivery, mutated: false };
    }
    const next = { ...delivery };
    let mutated = false;
    if ("mode" in patch && patch.mode !== next.mode) {
        next.mode = patch.mode;
        mutated = true;
    }
    if ("channel" in patch && patch.channel !== next.channel) {
        next.channel = patch.channel;
        mutated = true;
    }
    if ("to" in patch && patch.to !== next.to) {
        next.to = patch.to;
        mutated = true;
    }
    if ("threadId" in patch && patch.threadId !== next.threadId) {
        next.threadId = patch.threadId;
        mutated = true;
    }
    if ("bestEffort" in patch && patch.bestEffort !== next.bestEffort) {
        next.bestEffort = patch.bestEffort;
        mutated = true;
    }
    return { delivery: next, mutated };
}
function normalizeLegacyDeliveryInput(params) {
    if (!params.payload || !hasLegacyDeliveryHints(params.payload)) {
        return {
            delivery: params.delivery ?? undefined,
            mutated: false,
        };
    }
    const nextDelivery = params.delivery
        ? mergeLegacyDeliveryInto(params.delivery, params.payload)
        : {
            delivery: buildDeliveryFromLegacyPayload(params.payload),
            mutated: true,
        };
    stripLegacyDeliveryFields(params.payload);
    return {
        delivery: nextDelivery.delivery,
        mutated: true,
    };
}
function stripLegacyDeliveryFields(payload) {
    if ("deliver" in payload) {
        delete payload.deliver;
    }
    if ("channel" in payload) {
        delete payload.channel;
    }
    if ("provider" in payload) {
        delete payload.provider;
    }
    if ("to" in payload) {
        delete payload.to;
    }
    if ("threadId" in payload) {
        delete payload.threadId;
    }
    if ("bestEffortDeliver" in payload) {
        delete payload.bestEffortDeliver;
    }
}
