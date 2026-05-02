"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.printModelTable = printModelTable;
const runtime_js_1 = require("../../runtime.js");
const theme_js_1 = require("../../terminal/theme.js");
const list_format_js_1 = require("./list.format.js");
const shared_js_1 = require("./shared.js");
const MODEL_PAD = 42;
const INPUT_PAD = 10;
const CTX_PAD = 8;
const LOCAL_PAD = 5;
const AUTH_PAD = 5;
function printModelTable(rows, runtime, opts = {}) {
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, {
            count: rows.length,
            models: rows,
        });
        return;
    }
    if (opts.plain) {
        for (const row of rows) {
            runtime.log(row.key);
        }
        return;
    }
    const rich = (0, list_format_js_1.isRich)(opts);
    const header = [
        (0, list_format_js_1.pad)("Model", MODEL_PAD),
        (0, list_format_js_1.pad)("Input", INPUT_PAD),
        (0, list_format_js_1.pad)("Ctx", CTX_PAD),
        (0, list_format_js_1.pad)("Local", LOCAL_PAD),
        (0, list_format_js_1.pad)("Auth", AUTH_PAD),
        "Tags",
    ].join(" ");
    runtime.log(rich ? theme_js_1.theme.heading(header) : header);
    for (const row of rows) {
        const keyLabel = (0, list_format_js_1.pad)((0, list_format_js_1.truncate)(row.key, MODEL_PAD), MODEL_PAD);
        const inputLabel = (0, list_format_js_1.pad)(row.input || "-", INPUT_PAD);
        const ctxLabel = (0, list_format_js_1.pad)((0, shared_js_1.formatTokenK)(row.contextWindow), CTX_PAD);
        const localText = row.local === null ? "-" : row.local ? "yes" : "no";
        const localLabel = (0, list_format_js_1.pad)(localText, LOCAL_PAD);
        const authText = row.available === null ? "-" : row.available ? "yes" : "no";
        const authLabel = (0, list_format_js_1.pad)(authText, AUTH_PAD);
        const tagsLabel = row.tags.length > 0
            ? rich
                ? row.tags.map((tag) => (0, list_format_js_1.formatTag)(tag, rich)).join(",")
                : row.tags.join(",")
            : "";
        const coloredInput = (0, theme_js_1.colorize)(rich, row.input.includes("image") ? theme_js_1.theme.accentBright : theme_js_1.theme.info, inputLabel);
        const coloredLocal = (0, theme_js_1.colorize)(rich, row.local === null ? theme_js_1.theme.muted : row.local ? theme_js_1.theme.success : theme_js_1.theme.muted, localLabel);
        const coloredAuth = (0, theme_js_1.colorize)(rich, row.available === null ? theme_js_1.theme.muted : row.available ? theme_js_1.theme.success : theme_js_1.theme.error, authLabel);
        const line = [
            rich ? theme_js_1.theme.accent(keyLabel) : keyLabel,
            coloredInput,
            ctxLabel,
            coloredLocal,
            coloredAuth,
            tagsLabel,
        ].join(" ");
        runtime.log(line);
    }
}
