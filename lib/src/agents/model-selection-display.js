"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveModelDisplayRef = resolveModelDisplayRef;
exports.resolveModelDisplayName = resolveModelDisplayName;
exports.resolveSessionInfoModelSelection = resolveSessionInfoModelSelection;
function resolveModelDisplayRef(params) {
    const runtimeModel = params.runtimeModel?.trim();
    const runtimeProvider = params.runtimeProvider?.trim();
    if (runtimeModel) {
        if (runtimeModel.includes("/")) {
            return runtimeModel;
        }
        if (runtimeProvider) {
            return `${runtimeProvider}/${runtimeModel}`;
        }
        return runtimeModel;
    }
    if (runtimeProvider) {
        return runtimeProvider;
    }
    const overrideModel = params.overrideModel?.trim();
    const overrideProvider = params.overrideProvider?.trim();
    if (overrideModel) {
        if (overrideModel.includes("/")) {
            return overrideModel;
        }
        if (overrideProvider) {
            return `${overrideProvider}/${overrideModel}`;
        }
        return overrideModel;
    }
    if (overrideProvider) {
        return overrideProvider;
    }
    const fallbackModel = params.fallbackModel?.trim();
    return fallbackModel || undefined;
}
function resolveModelDisplayName(params) {
    const modelRef = resolveModelDisplayRef(params);
    if (!modelRef) {
        return "model n/a";
    }
    const slash = modelRef.lastIndexOf("/");
    if (slash >= 0 && slash < modelRef.length - 1) {
        return modelRef.slice(slash + 1);
    }
    return modelRef;
}
function resolveSessionInfoModelSelection(params) {
    if (params.entryProvider !== undefined || params.entryModel !== undefined) {
        return {
            modelProvider: params.entryProvider ?? params.currentProvider ?? undefined,
            model: params.entryModel ?? params.currentModel ?? undefined,
        };
    }
    const overrideModel = params.overrideModel?.trim();
    if (overrideModel) {
        const overrideProvider = params.overrideProvider?.trim();
        const currentProvider = params.currentProvider ?? undefined;
        return {
            modelProvider: overrideProvider || currentProvider,
            model: overrideModel,
        };
    }
    return {
        modelProvider: params.currentProvider ?? undefined,
        model: params.currentModel ?? undefined,
    };
}
