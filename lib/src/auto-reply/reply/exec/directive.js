"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractExecDirective = extractExecDirective;
const exec_approvals_js_1 = require("../../../infra/exec-approvals.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const directive_parsing_js_1 = require("../directive-parsing.js");
function normalizeExecSecurity(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (normalized === "deny" || normalized === "allowlist" || normalized === "full") {
        return normalized;
    }
    return undefined;
}
function normalizeExecAsk(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (normalized === "off" || normalized === "on-miss" || normalized === "always") {
        return normalized;
    }
    return undefined;
}
function parseExecDirectiveArgs(raw) {
    const len = raw.length;
    let i = (0, directive_parsing_js_1.skipDirectiveArgPrefix)(raw);
    let consumed = i;
    let execHost;
    let execSecurity;
    let execAsk;
    let execNode;
    let rawExecHost;
    let rawExecSecurity;
    let rawExecAsk;
    let rawExecNode;
    let hasExecOptions = false;
    let invalidHost = false;
    let invalidSecurity = false;
    let invalidAsk = false;
    let invalidNode = false;
    const takeToken = () => {
        const res = (0, directive_parsing_js_1.takeDirectiveToken)(raw, i);
        i = res.nextIndex;
        return res.token;
    };
    const splitToken = (token) => {
        const eq = token.indexOf("=");
        const colon = token.indexOf(":");
        const idx = eq === -1 ? colon : colon === -1 ? eq : Math.min(eq, colon);
        if (idx === -1) {
            return null;
        }
        const key = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(token.slice(0, idx));
        const value = token.slice(idx + 1).trim();
        if (!key) {
            return null;
        }
        return { key, value };
    };
    for (;;) {
        if (i >= len) {
            break;
        }
        const token = takeToken();
        if (!token) {
            break;
        }
        const parsed = splitToken(token);
        if (!parsed) {
            break;
        }
        const { key, value } = parsed;
        if (key === "host") {
            rawExecHost = value;
            execHost = (0, exec_approvals_js_1.normalizeExecTarget)(value) ?? undefined;
            if (!execHost) {
                invalidHost = true;
            }
            hasExecOptions = true;
            consumed = i;
            continue;
        }
        if (key === "security") {
            rawExecSecurity = value;
            execSecurity = normalizeExecSecurity(value);
            if (!execSecurity) {
                invalidSecurity = true;
            }
            hasExecOptions = true;
            consumed = i;
            continue;
        }
        if (key === "ask") {
            rawExecAsk = value;
            execAsk = normalizeExecAsk(value);
            if (!execAsk) {
                invalidAsk = true;
            }
            hasExecOptions = true;
            consumed = i;
            continue;
        }
        if (key === "node") {
            rawExecNode = value;
            const trimmed = value.trim();
            if (!trimmed) {
                invalidNode = true;
            }
            else {
                execNode = trimmed;
            }
            hasExecOptions = true;
            consumed = i;
            continue;
        }
        break;
    }
    return {
        consumed,
        execHost,
        execSecurity,
        execAsk,
        execNode,
        rawExecHost,
        rawExecSecurity,
        rawExecAsk,
        rawExecNode,
        hasExecOptions,
        invalidHost,
        invalidSecurity,
        invalidAsk,
        invalidNode,
    };
}
function extractExecDirective(body) {
    if (!body) {
        return {
            cleaned: "",
            hasDirective: false,
            hasExecOptions: false,
            invalidHost: false,
            invalidSecurity: false,
            invalidAsk: false,
            invalidNode: false,
        };
    }
    const re = /(?:^|\s)\/exec(?=$|\s|:)/i;
    const match = re.exec(body);
    if (!match) {
        return {
            cleaned: body.trim(),
            hasDirective: false,
            hasExecOptions: false,
            invalidHost: false,
            invalidSecurity: false,
            invalidAsk: false,
            invalidNode: false,
        };
    }
    const start = match.index + match[0].indexOf("/exec");
    const argsStart = start + "/exec".length;
    const parsed = parseExecDirectiveArgs(body.slice(argsStart));
    const cleanedRaw = `${body.slice(0, start)} ${body.slice(argsStart + parsed.consumed)}`;
    const cleaned = cleanedRaw.replace(/\s+/g, " ").trim();
    return {
        cleaned,
        hasDirective: true,
        execHost: parsed.execHost,
        execSecurity: parsed.execSecurity,
        execAsk: parsed.execAsk,
        execNode: parsed.execNode,
        rawExecHost: parsed.rawExecHost,
        rawExecSecurity: parsed.rawExecSecurity,
        rawExecAsk: parsed.rawExecAsk,
        rawExecNode: parsed.rawExecNode,
        hasExecOptions: parsed.hasExecOptions,
        invalidHost: parsed.invalidHost,
        invalidSecurity: parsed.invalidSecurity,
        invalidAsk: parsed.invalidAsk,
        invalidNode: parsed.invalidNode,
    };
}
