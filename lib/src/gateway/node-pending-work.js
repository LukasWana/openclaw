"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NODE_PENDING_WORK_PRIORITIES = exports.NODE_PENDING_WORK_TYPES = void 0;
exports.enqueueNodePendingWork = enqueueNodePendingWork;
exports.drainNodePendingWork = drainNodePendingWork;
exports.acknowledgeNodePendingWork = acknowledgeNodePendingWork;
exports.resetNodePendingWorkForTests = resetNodePendingWorkForTests;
exports.getNodePendingWorkStateCountForTests = getNodePendingWorkStateCountForTests;
const node_crypto_1 = require("node:crypto");
exports.NODE_PENDING_WORK_TYPES = ["status.request", "location.request"];
exports.NODE_PENDING_WORK_PRIORITIES = ["default", "normal", "high"];
const DEFAULT_STATUS_ITEM_ID = "baseline-status";
const DEFAULT_STATUS_PRIORITY = "default";
const DEFAULT_PRIORITY = "normal";
const DEFAULT_MAX_ITEMS = 4;
const MAX_ITEMS = 10;
const PRIORITY_RANK = {
    high: 3,
    normal: 2,
    default: 1,
};
const stateByNodeId = new Map();
function getOrCreateState(nodeId) {
    let state = stateByNodeId.get(nodeId);
    if (!state) {
        state = {
            revision: 0,
            itemsById: new Map(),
        };
        stateByNodeId.set(nodeId, state);
    }
    return state;
}
function pruneExpired(state, nowMs) {
    let changed = false;
    for (const [id, item] of state.itemsById) {
        if (item.expiresAtMs !== null && item.expiresAtMs <= nowMs) {
            state.itemsById.delete(id);
            changed = true;
        }
    }
    if (changed) {
        state.revision += 1;
    }
    return changed;
}
function pruneStateIfEmpty(nodeId, state) {
    if (state.itemsById.size === 0) {
        stateByNodeId.delete(nodeId);
    }
}
function sortedItems(state) {
    return [...state.itemsById.values()].toSorted((a, b) => {
        const priorityDelta = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
        if (priorityDelta !== 0) {
            return priorityDelta;
        }
        if (a.createdAtMs !== b.createdAtMs) {
            return a.createdAtMs - b.createdAtMs;
        }
        return a.id.localeCompare(b.id);
    });
}
function makeBaselineStatusItem(nowMs) {
    return {
        id: DEFAULT_STATUS_ITEM_ID,
        type: "status.request",
        priority: DEFAULT_STATUS_PRIORITY,
        createdAtMs: nowMs,
        expiresAtMs: null,
    };
}
function enqueueNodePendingWork(params) {
    const nodeId = params.nodeId.trim();
    if (!nodeId) {
        throw new Error("nodeId required");
    }
    const nowMs = Date.now();
    const state = getOrCreateState(nodeId);
    pruneExpired(state, nowMs);
    const existing = [...state.itemsById.values()].find((item) => item.type === params.type);
    if (existing) {
        return { revision: state.revision, item: existing, deduped: true };
    }
    const item = {
        id: (0, node_crypto_1.randomUUID)(),
        type: params.type,
        priority: params.priority ?? DEFAULT_PRIORITY,
        createdAtMs: nowMs,
        expiresAtMs: typeof params.expiresInMs === "number" && Number.isFinite(params.expiresInMs)
            ? nowMs + Math.max(1000, Math.trunc(params.expiresInMs))
            : null,
        ...(params.payload ? { payload: params.payload } : {}),
    };
    state.itemsById.set(item.id, item);
    state.revision += 1;
    return { revision: state.revision, item, deduped: false };
}
function drainNodePendingWork(nodeId, opts = {}) {
    const normalizedNodeId = nodeId.trim();
    if (!normalizedNodeId) {
        return { revision: 0, items: [], hasMore: false };
    }
    const nowMs = opts.nowMs ?? Date.now();
    const state = stateByNodeId.get(normalizedNodeId);
    const revision = state?.revision ?? 0;
    if (state) {
        pruneExpired(state, nowMs);
        pruneStateIfEmpty(normalizedNodeId, state);
    }
    const maxItems = Math.min(MAX_ITEMS, Math.max(1, Math.trunc(opts.maxItems ?? DEFAULT_MAX_ITEMS)));
    const explicitItems = state ? sortedItems(state) : [];
    const items = explicitItems.slice(0, maxItems);
    const hasExplicitStatus = explicitItems.some((item) => item.type === "status.request");
    const includeBaseline = opts.includeDefaultStatus !== false && !hasExplicitStatus;
    if (includeBaseline && items.length < maxItems) {
        items.push(makeBaselineStatusItem(nowMs));
    }
    const explicitReturnedCount = items.filter((item) => item.id !== DEFAULT_STATUS_ITEM_ID).length;
    const baselineIncluded = items.some((item) => item.id === DEFAULT_STATUS_ITEM_ID);
    return {
        revision,
        items,
        hasMore: explicitItems.length > explicitReturnedCount || (includeBaseline && !baselineIncluded),
    };
}
function acknowledgeNodePendingWork(params) {
    const nodeId = params.nodeId.trim();
    if (!nodeId) {
        return { revision: 0, removedItemIds: [] };
    }
    const state = stateByNodeId.get(nodeId);
    if (!state) {
        return { revision: 0, removedItemIds: [] };
    }
    const removedItemIds = [];
    for (const itemId of params.itemIds) {
        const trimmedId = itemId.trim();
        if (!trimmedId || trimmedId === DEFAULT_STATUS_ITEM_ID) {
            continue;
        }
        if (state.itemsById.delete(trimmedId)) {
            removedItemIds.push(trimmedId);
        }
    }
    if (removedItemIds.length > 0) {
        state.revision += 1;
    }
    pruneStateIfEmpty(nodeId, state);
    return { revision: state.revision, removedItemIds };
}
function resetNodePendingWorkForTests() {
    stateByNodeId.clear();
}
function getNodePendingWorkStateCountForTests() {
    return stateByNodeId.size;
}
