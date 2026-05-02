"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChannelHealthMonitorSchema = exports.ChannelHeartbeatVisibilitySchema = void 0;
const zod_1 = require("zod");
exports.ChannelHeartbeatVisibilitySchema = zod_1.z
    .object({
    showOk: zod_1.z.boolean().optional(),
    showAlerts: zod_1.z.boolean().optional(),
    useIndicator: zod_1.z.boolean().optional(),
})
    .strict()
    .optional();
exports.ChannelHealthMonitorSchema = zod_1.z
    .object({
    enabled: zod_1.z.boolean().optional(),
})
    .strict()
    .optional();
