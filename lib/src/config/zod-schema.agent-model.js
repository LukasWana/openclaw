"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentModelSchema = void 0;
const zod_1 = require("zod");
exports.AgentModelSchema = zod_1.z.union([
    zod_1.z.string(),
    zod_1.z
        .object({
        primary: zod_1.z.string().optional(),
        fallbacks: zod_1.z.array(zod_1.z.string()).optional(),
    })
        .strict(),
]);
