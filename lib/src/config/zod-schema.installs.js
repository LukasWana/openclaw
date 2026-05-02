"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PluginInstallRecordShape = exports.InstallRecordShape = exports.PluginInstallSourceSchema = exports.InstallSourceSchema = void 0;
const zod_1 = require("zod");
exports.InstallSourceSchema = zod_1.z.union([
    zod_1.z.literal("npm"),
    zod_1.z.literal("archive"),
    zod_1.z.literal("path"),
    zod_1.z.literal("clawhub"),
]);
exports.PluginInstallSourceSchema = zod_1.z.union([exports.InstallSourceSchema, zod_1.z.literal("marketplace")]);
exports.InstallRecordShape = {
    source: exports.InstallSourceSchema,
    spec: zod_1.z.string().optional(),
    sourcePath: zod_1.z.string().optional(),
    installPath: zod_1.z.string().optional(),
    version: zod_1.z.string().optional(),
    resolvedName: zod_1.z.string().optional(),
    resolvedVersion: zod_1.z.string().optional(),
    resolvedSpec: zod_1.z.string().optional(),
    integrity: zod_1.z.string().optional(),
    shasum: zod_1.z.string().optional(),
    resolvedAt: zod_1.z.string().optional(),
    installedAt: zod_1.z.string().optional(),
    clawhubUrl: zod_1.z.string().optional(),
    clawhubPackage: zod_1.z.string().optional(),
    clawhubFamily: zod_1.z.union([zod_1.z.literal("code-plugin"), zod_1.z.literal("bundle-plugin")]).optional(),
    clawhubChannel: zod_1.z
        .union([zod_1.z.literal("official"), zod_1.z.literal("community"), zod_1.z.literal("private")])
        .optional(),
};
exports.PluginInstallRecordShape = {
    ...exports.InstallRecordShape,
    source: exports.PluginInstallSourceSchema,
    marketplaceName: zod_1.z.string().optional(),
    marketplaceSource: zod_1.z.string().optional(),
    marketplacePlugin: zod_1.z.string().optional(),
};
