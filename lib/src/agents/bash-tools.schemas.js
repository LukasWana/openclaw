"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.processSchema = exports.execSchema = void 0;
const typebox_1 = require("@sinclair/typebox");
exports.execSchema = typebox_1.Type.Object({
    command: typebox_1.Type.String({ description: "Shell command to execute" }),
    workdir: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Working directory (defaults to cwd)" })),
    env: typebox_1.Type.Optional(typebox_1.Type.Record(typebox_1.Type.String(), typebox_1.Type.String())),
    yieldMs: typebox_1.Type.Optional(typebox_1.Type.Number({
        description: "Milliseconds to wait before backgrounding (default 10000)",
    })),
    background: typebox_1.Type.Optional(typebox_1.Type.Boolean({ description: "Run in background immediately" })),
    timeout: typebox_1.Type.Optional(typebox_1.Type.Number({
        description: "Timeout in seconds (optional, kills process on expiry)",
    })),
    pty: typebox_1.Type.Optional(typebox_1.Type.Boolean({
        description: "Run in a pseudo-terminal (PTY) when available (TTY-required CLIs, coding agents)",
    })),
    elevated: typebox_1.Type.Optional(typebox_1.Type.Boolean({
        description: "Run on the host with elevated permissions (if allowed)",
    })),
    host: typebox_1.Type.Optional(typebox_1.Type.String({
        description: "Exec host/target (auto|sandbox|gateway|node).",
    })),
    security: typebox_1.Type.Optional(typebox_1.Type.String({
        description: "Exec security mode (deny|allowlist|full).",
    })),
    ask: typebox_1.Type.Optional(typebox_1.Type.String({
        description: "Exec ask mode (off|on-miss|always).",
    })),
    node: typebox_1.Type.Optional(typebox_1.Type.String({
        description: "Node id/name for host=node.",
    })),
});
exports.processSchema = typebox_1.Type.Object({
    action: typebox_1.Type.String({ description: "Process action" }),
    sessionId: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Session id for actions other than list" })),
    data: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Data to write for write" })),
    keys: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String(), { description: "Key tokens to send for send-keys" })),
    hex: typebox_1.Type.Optional(typebox_1.Type.Array(typebox_1.Type.String(), { description: "Hex bytes to send for send-keys" })),
    literal: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Literal string for send-keys" })),
    text: typebox_1.Type.Optional(typebox_1.Type.String({ description: "Text to paste for paste" })),
    bracketed: typebox_1.Type.Optional(typebox_1.Type.Boolean({ description: "Wrap paste in bracketed mode" })),
    eof: typebox_1.Type.Optional(typebox_1.Type.Boolean({ description: "Close stdin after write" })),
    offset: typebox_1.Type.Optional(typebox_1.Type.Number({ description: "Log offset" })),
    limit: typebox_1.Type.Optional(typebox_1.Type.Number({ description: "Log length" })),
    timeout: typebox_1.Type.Optional(typebox_1.Type.Number({
        description: "For poll: wait up to this many milliseconds before returning",
        minimum: 0,
    })),
});
