"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.safeParseWithSchema = safeParseWithSchema;
exports.safeParseJsonWithSchema = safeParseJsonWithSchema;
function safeParseWithSchema(schema, value) {
    const parsed = schema.safeParse(value);
    return parsed.success ? parsed.data : null;
}
function safeParseJsonWithSchema(schema, raw) {
    try {
        return safeParseWithSchema(schema, JSON.parse(raw));
    }
    catch {
        return null;
    }
}
