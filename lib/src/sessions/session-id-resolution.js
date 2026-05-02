"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSessionIdMatchSelection = resolveSessionIdMatchSelection;
exports.resolvePreferredSessionKeyForSessionIdMatches = resolvePreferredSessionKeyForSessionIdMatches;
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function compareNormalizedUpdatedAtDescending(a, b) {
    return (b.entry?.updatedAt ?? 0) - (a.entry?.updatedAt ?? 0);
}
function compareStoreKeys(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
}
function normalizeSessionIdMatches(matches, normalizedSessionId) {
    return matches.map(([sessionKey, entry]) => {
        const normalizedSessionKey = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionKey);
        const normalizedRequestKey = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, session_key_js_1.toAgentRequestSessionKey)(sessionKey) ?? sessionKey);
        return {
            sessionKey,
            entry,
            normalizedSessionKey,
            normalizedRequestKey,
            isCanonicalSessionKey: sessionKey === normalizedSessionKey,
            isStructural: normalizedSessionKey.endsWith(`:${normalizedSessionId}`) ||
                normalizedRequestKey === normalizedSessionId ||
                normalizedRequestKey.endsWith(`:${normalizedSessionId}`),
        };
    });
}
function collapseAliasMatches(matches) {
    const grouped = new Map();
    for (const match of matches) {
        const bucket = grouped.get(match.normalizedRequestKey);
        if (bucket) {
            bucket.push(match);
        }
        else {
            grouped.set(match.normalizedRequestKey, [match]);
        }
    }
    return Array.from(grouped.values(), (group) => {
        if (group.length === 1) {
            return group[0];
        }
        return [...group].toSorted((a, b) => {
            const timeDiff = compareNormalizedUpdatedAtDescending(a, b);
            if (timeDiff !== 0) {
                return timeDiff;
            }
            if (a.isCanonicalSessionKey !== b.isCanonicalSessionKey) {
                return a.isCanonicalSessionKey ? -1 : 1;
            }
            return compareStoreKeys(a.normalizedSessionKey, b.normalizedSessionKey);
        })[0];
    });
}
function selectFreshestUniqueMatch(matches) {
    if (matches.length === 1) {
        return matches[0];
    }
    const sortedMatches = [...matches].toSorted(compareNormalizedUpdatedAtDescending);
    const [freshest, secondFreshest] = sortedMatches;
    if ((freshest?.entry?.updatedAt ?? 0) > (secondFreshest?.entry?.updatedAt ?? 0)) {
        return freshest;
    }
    return undefined;
}
function resolveSessionIdMatchSelection(matches, sessionId) {
    if (matches.length === 0) {
        return { kind: "none" };
    }
    const canonicalMatches = collapseAliasMatches(normalizeSessionIdMatches(matches, (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionId)));
    if (canonicalMatches.length === 1) {
        return { kind: "selected", sessionKey: canonicalMatches[0].sessionKey };
    }
    const structuralMatches = canonicalMatches.filter((match) => match.isStructural);
    const selectedStructuralMatch = selectFreshestUniqueMatch(structuralMatches);
    if (selectedStructuralMatch) {
        return { kind: "selected", sessionKey: selectedStructuralMatch.sessionKey };
    }
    if (structuralMatches.length > 1) {
        return { kind: "ambiguous", sessionKeys: structuralMatches.map((match) => match.sessionKey) };
    }
    const selectedCanonicalMatch = selectFreshestUniqueMatch(canonicalMatches);
    if (selectedCanonicalMatch) {
        return { kind: "selected", sessionKey: selectedCanonicalMatch.sessionKey };
    }
    return { kind: "ambiguous", sessionKeys: canonicalMatches.map((match) => match.sessionKey) };
}
function resolvePreferredSessionKeyForSessionIdMatches(matches, sessionId) {
    const selection = resolveSessionIdMatchSelection(matches, sessionId);
    return selection.kind === "selected" ? selection.sessionKey : undefined;
}
