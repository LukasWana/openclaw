"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createLazyRuntimeSurface = createLazyRuntimeSurface;
exports.createLazyRuntimeModule = createLazyRuntimeModule;
exports.createLazyRuntimeNamedExport = createLazyRuntimeNamedExport;
exports.createLazyRuntimeMethod = createLazyRuntimeMethod;
exports.createLazyRuntimeMethodBinder = createLazyRuntimeMethodBinder;
function createLazyRuntimeSurface(importer, select) {
    let cached = null;
    return () => {
        cached ?? (cached = importer().then(select));
        return cached;
    };
}
/** Cache the raw dynamically imported runtime module behind a stable loader. */
function createLazyRuntimeModule(importer) {
    return createLazyRuntimeSurface(importer, (module) => module);
}
/** Cache a single named runtime export without repeating a custom selector closure per caller. */
function createLazyRuntimeNamedExport(importer, key) {
    return createLazyRuntimeSurface(importer, (module) => module[key]);
}
function createLazyRuntimeMethod(load, select) {
    const invoke = async (...args) => {
        const method = select(await load());
        return await method(...args);
    };
    return invoke;
}
function createLazyRuntimeMethodBinder(load) {
    return function (select) {
        return createLazyRuntimeMethod(load, select);
    };
}
