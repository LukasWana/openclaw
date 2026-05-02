"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scanLegacyToolsBySenderKeys = scanLegacyToolsBySenderKeys;
exports.collectLegacyToolsBySenderWarnings = collectLegacyToolsBySenderWarnings;
exports.maybeRepairLegacyToolsBySenderKeys = maybeRepairLegacyToolsBySenderKeys;
const types_tools_js_1 = require("../../../config/types.tools.js");
const ansi_js_1 = require("../../../terminal/ansi.js");
const doctor_config_analysis_js_1 = require("../../doctor-config-analysis.js");
const object_js_1 = require("./object.js");
function collectLegacyToolsBySenderKeyHits(value, pathParts, hits) {
    if (Array.isArray(value)) {
        for (const [index, entry] of value.entries()) {
            collectLegacyToolsBySenderKeyHits(entry, [...pathParts, index], hits);
        }
        return;
    }
    const record = (0, object_js_1.asObjectRecord)(value);
    if (!record) {
        return;
    }
    const toolsBySender = (0, object_js_1.asObjectRecord)(record.toolsBySender);
    if (toolsBySender) {
        const path = [...pathParts, "toolsBySender"];
        const pathLabel = (0, doctor_config_analysis_js_1.formatConfigPath)(path);
        for (const rawKey of Object.keys(toolsBySender)) {
            const trimmed = rawKey.trim();
            if (!trimmed || trimmed === "*" || (0, types_tools_js_1.parseToolsBySenderTypedKey)(trimmed)) {
                continue;
            }
            hits.push({
                toolsBySenderPath: path,
                pathLabel,
                key: rawKey,
                targetKey: `id:${trimmed}`,
            });
        }
    }
    for (const [key, nested] of Object.entries(record)) {
        if (key === "toolsBySender") {
            continue;
        }
        collectLegacyToolsBySenderKeyHits(nested, [...pathParts, key], hits);
    }
}
function scanLegacyToolsBySenderKeys(cfg) {
    const hits = [];
    collectLegacyToolsBySenderKeyHits(cfg, [], hits);
    return hits;
}
function collectLegacyToolsBySenderWarnings(params) {
    if (params.hits.length === 0) {
        return [];
    }
    const sample = params.hits[0];
    const sampleLabel = (0, ansi_js_1.sanitizeForLog)(sample ? `${sample.pathLabel}.${sample.key}` : "toolsBySender");
    return [
        `- Found ${params.hits.length} legacy untyped toolsBySender key${params.hits.length === 1 ? "" : "s"} (for example ${sampleLabel}).`,
        "- Untyped sender keys are deprecated; use explicit prefixes (id:, e164:, username:, name:).",
        `- Run "${params.doctorFixCommand}" to migrate legacy keys to typed id: entries.`,
    ];
}
function maybeRepairLegacyToolsBySenderKeys(cfg) {
    const hits = scanLegacyToolsBySenderKeys(cfg);
    if (hits.length === 0) {
        return { config: cfg, changes: [] };
    }
    const next = structuredClone(cfg);
    const summary = new Map();
    let changed = false;
    for (const hit of hits) {
        const toolsBySender = (0, object_js_1.asObjectRecord)((0, doctor_config_analysis_js_1.resolveConfigPathTarget)(next, hit.toolsBySenderPath));
        if (!toolsBySender || !(hit.key in toolsBySender)) {
            continue;
        }
        const row = summary.get(hit.pathLabel) ?? { migrated: 0, dropped: 0, examples: [] };
        if (toolsBySender[hit.targetKey] === undefined) {
            toolsBySender[hit.targetKey] = toolsBySender[hit.key];
            row.migrated++;
            if (row.examples.length < 3) {
                row.examples.push(`${hit.key} -> ${hit.targetKey}`);
            }
        }
        else {
            row.dropped++;
            if (row.examples.length < 3) {
                row.examples.push(`${hit.key} (kept existing ${hit.targetKey})`);
            }
        }
        delete toolsBySender[hit.key];
        summary.set(hit.pathLabel, row);
        changed = true;
    }
    if (!changed) {
        return { config: cfg, changes: [] };
    }
    const changes = [];
    for (const [pathLabel, row] of summary) {
        if (row.migrated > 0) {
            const suffix = row.examples.length > 0 ? ` (${row.examples.join(", ")})` : "";
            changes.push(`- ${pathLabel}: migrated ${row.migrated} legacy key${row.migrated === 1 ? "" : "s"} to typed id: entries${suffix}.`);
        }
        if (row.dropped > 0) {
            changes.push(`- ${pathLabel}: removed ${row.dropped} legacy key${row.dropped === 1 ? "" : "s"} where typed id: entries already existed.`);
        }
    }
    return { config: next, changes };
}
