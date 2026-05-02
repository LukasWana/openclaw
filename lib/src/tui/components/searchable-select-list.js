"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SearchableSelectList = void 0;
const pi_tui_1 = require("@mariozechner/pi-tui");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const ansi_js_1 = require("../../terminal/ansi.js");
const fuzzy_filter_js_1 = require("./fuzzy-filter.js");
const ANSI_ESCAPE = String.fromCharCode(27);
const ANSI_SGR_REGEX = new RegExp(`${ANSI_ESCAPE}\\[[0-9;]*m`, "g");
/**
 * A select list with a search input at the top for fuzzy filtering.
 */
class SearchableSelectList {
    constructor(items, maxVisible, theme) {
        this.selectedIndex = 0;
        this.regexCache = new Map();
        this.compareByScore = (a, b) => {
            if (a.tier !== b.tier) {
                return a.tier - b.tier;
            }
            if (a.score !== b.score) {
                return a.score - b.score;
            }
            return this.getItemLabel(a.item).localeCompare(this.getItemLabel(b.item));
        };
        this.items = items;
        this.filteredItems = items;
        this.maxVisible = maxVisible;
        this.theme = theme;
        this.searchInput = new pi_tui_1.Input();
    }
    getCachedRegex(pattern) {
        let regex = this.regexCache.get(pattern);
        if (!regex) {
            regex = new RegExp(this.escapeRegex(pattern), "gi");
            this.regexCache.set(pattern, regex);
        }
        return regex;
    }
    updateFilter() {
        const query = this.searchInput.getValue().trim();
        if (!query) {
            this.filteredItems = this.items;
        }
        else {
            this.filteredItems = this.smartFilter(query);
        }
        // Reset selection when filter changes
        this.selectedIndex = 0;
        this.notifySelectionChange();
    }
    /**
     * Smart filtering that prioritizes:
     * 1. Exact substring match in label (highest priority)
     * 2. Word-boundary prefix match in label
     * 3. Exact substring in description
     * 4. Fuzzy match (lowest priority)
     */
    smartFilter(query) {
        const q = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(query);
        const scoredItems = [];
        const fuzzyCandidates = [];
        for (const item of this.items) {
            const rawLabel = this.getItemLabel(item);
            const rawDesc = item.description ?? "";
            const label = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, ansi_js_1.stripAnsi)(rawLabel));
            const desc = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, ansi_js_1.stripAnsi)(rawDesc));
            // Tier 1: Exact substring in label
            const labelIndex = label.indexOf(q);
            if (labelIndex !== -1) {
                scoredItems.push({ item, tier: 0, score: labelIndex });
                continue;
            }
            // Tier 2: Word-boundary prefix in label
            const wordBoundaryIndex = (0, fuzzy_filter_js_1.findWordBoundaryIndex)(label, q);
            if (wordBoundaryIndex !== null) {
                scoredItems.push({ item, tier: 1, score: wordBoundaryIndex });
                continue;
            }
            // Tier 3: Exact substring in description
            const descIndex = desc.indexOf(q);
            if (descIndex !== -1) {
                scoredItems.push({ item, tier: 2, score: descIndex });
                continue;
            }
            // Tier 4: Fuzzy match (score 300+)
            const searchText = item.searchText ?? "";
            fuzzyCandidates.push({
                item,
                searchTextLower: (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)([rawLabel, rawDesc, searchText]
                    .map((value) => (0, ansi_js_1.stripAnsi)(value))
                    .filter(Boolean)
                    .join(" ")),
            });
        }
        scoredItems.sort(this.compareByScore);
        const fuzzyMatches = (0, fuzzy_filter_js_1.fuzzyFilterLower)(fuzzyCandidates, q);
        return [...scoredItems.map((s) => s.item), ...fuzzyMatches.map((entry) => entry.item)];
    }
    escapeRegex(str) {
        return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }
    getItemLabel(item) {
        return item.label || item.value;
    }
    splitAnsiParts(text) {
        const parts = [];
        ANSI_SGR_REGEX.lastIndex = 0;
        let lastIndex = 0;
        let match;
        while ((match = ANSI_SGR_REGEX.exec(text)) !== null) {
            if (match.index > lastIndex) {
                parts.push({ text: text.slice(lastIndex, match.index), isAnsi: false });
            }
            parts.push({ text: match[0], isAnsi: true });
            lastIndex = match.index + match[0].length;
        }
        if (lastIndex < text.length) {
            parts.push({ text: text.slice(lastIndex), isAnsi: false });
        }
        return parts;
    }
    highlightMatch(text, query) {
        const tokens = query
            .trim()
            .split(/\s+/)
            .map((token) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(token))
            .filter((token) => token.length > 0);
        if (tokens.length === 0) {
            return text;
        }
        const uniqueTokens = Array.from(new Set(tokens)).toSorted((a, b) => b.length - a.length);
        let parts = this.splitAnsiParts(text);
        for (const token of uniqueTokens) {
            const regex = this.getCachedRegex(token);
            const nextParts = [];
            for (const part of parts) {
                if (part.isAnsi) {
                    nextParts.push(part);
                    continue;
                }
                regex.lastIndex = 0;
                const replaced = part.text.replace(regex, (match) => this.theme.matchHighlight(match));
                if (replaced === part.text) {
                    nextParts.push(part);
                    continue;
                }
                nextParts.push(...this.splitAnsiParts(replaced));
            }
            parts = nextParts;
        }
        return parts.map((part) => part.text).join("");
    }
    setSelectedIndex(index) {
        this.selectedIndex = Math.max(0, Math.min(index, this.filteredItems.length - 1));
    }
    invalidate() {
        this.searchInput.invalidate();
    }
    render(width) {
        const lines = [];
        // Search input line
        const promptText = "search: ";
        const prompt = this.theme.searchPrompt(promptText);
        const inputWidth = Math.max(1, width - (0, ansi_js_1.visibleWidth)(prompt));
        const inputLines = this.searchInput.render(inputWidth);
        const inputText = inputLines[0] ?? "";
        lines.push(`${prompt}${this.theme.searchInput(inputText)}`);
        lines.push(""); // Spacer
        const query = this.searchInput.getValue().trim();
        // If no items match filter, show message
        if (this.filteredItems.length === 0) {
            lines.push(this.theme.noMatch("  No matches"));
            return lines;
        }
        // Calculate visible range with scrolling
        const startIndex = Math.max(0, Math.min(this.selectedIndex - Math.floor(this.maxVisible / 2), this.filteredItems.length - this.maxVisible));
        const endIndex = Math.min(startIndex + this.maxVisible, this.filteredItems.length);
        // Render visible items
        for (let i = startIndex; i < endIndex; i++) {
            const item = this.filteredItems[i];
            if (!item) {
                continue;
            }
            const isSelected = i === this.selectedIndex;
            lines.push(this.renderItemLine(item, isSelected, width, query));
        }
        // Show scroll indicator if needed
        if (this.filteredItems.length > this.maxVisible) {
            const scrollInfo = `${this.selectedIndex + 1}/${this.filteredItems.length}`;
            lines.push(this.theme.scrollInfo(`  ${scrollInfo}`));
        }
        return lines;
    }
    renderItemLine(item, isSelected, width, query) {
        const prefix = isSelected ? "→ " : "  ";
        const prefixWidth = prefix.length;
        const displayValue = this.getItemLabel(item);
        const description = item.description;
        if (description) {
            const descriptionLayout = this.getDescriptionLayout(width, prefixWidth);
            if (descriptionLayout) {
                const truncatedValue = (0, pi_tui_1.truncateToWidth)(displayValue, descriptionLayout.maxValueWidth, "");
                const valueText = this.highlightMatch(truncatedValue, query);
                const usedByValue = (0, ansi_js_1.visibleWidth)(valueText);
                const remainingWidth = descriptionLayout.availableWidth - usedByValue;
                const descriptionWidth = remainingWidth - descriptionLayout.spacingWidth;
                if (descriptionWidth >= SearchableSelectList.DESCRIPTION_MIN_WIDTH) {
                    const spacing = " ".repeat(descriptionLayout.spacingWidth);
                    const truncatedDesc = (0, pi_tui_1.truncateToWidth)(description, descriptionWidth, "");
                    // Highlight plain text first, then apply theme styling to avoid corrupting ANSI codes
                    const highlightedDesc = this.highlightMatch(truncatedDesc, query);
                    const descText = isSelected ? highlightedDesc : this.theme.description(highlightedDesc);
                    const line = `${prefix}${valueText}${spacing}${descText}`;
                    return isSelected ? this.theme.selectedText(line) : line;
                }
            }
        }
        const maxWidth = width - prefixWidth - 2;
        const truncatedValue = (0, pi_tui_1.truncateToWidth)(displayValue, maxWidth, "");
        const valueText = this.highlightMatch(truncatedValue, query);
        const line = `${prefix}${valueText}`;
        return isSelected ? this.theme.selectedText(line) : line;
    }
    getDescriptionLayout(width, prefixWidth) {
        if (width <= SearchableSelectList.DESCRIPTION_LAYOUT_MIN_WIDTH) {
            return null;
        }
        const availableWidth = Math.max(1, width - prefixWidth - SearchableSelectList.RIGHT_MARGIN_WIDTH);
        const maxValueWidth = availableWidth -
            SearchableSelectList.DESCRIPTION_MIN_WIDTH -
            SearchableSelectList.DESCRIPTION_SPACING_WIDTH;
        if (maxValueWidth < 1) {
            return null;
        }
        return {
            availableWidth,
            maxValueWidth,
            spacingWidth: SearchableSelectList.DESCRIPTION_SPACING_WIDTH,
        };
    }
    handleInput(keyData) {
        if ((0, pi_tui_1.isKeyRelease)(keyData)) {
            return;
        }
        // Navigation keys
        if ((0, pi_tui_1.matchesKey)(keyData, "up") || (0, pi_tui_1.matchesKey)(keyData, "ctrl+p")) {
            this.selectedIndex = Math.max(0, this.selectedIndex - 1);
            this.notifySelectionChange();
            return;
        }
        if ((0, pi_tui_1.matchesKey)(keyData, "down") || (0, pi_tui_1.matchesKey)(keyData, "ctrl+n")) {
            this.selectedIndex = Math.min(this.filteredItems.length - 1, this.selectedIndex + 1);
            this.notifySelectionChange();
            return;
        }
        if ((0, pi_tui_1.matchesKey)(keyData, "enter")) {
            const item = this.filteredItems[this.selectedIndex];
            if (item && this.onSelect) {
                this.onSelect(item);
            }
            return;
        }
        if ((0, pi_tui_1.matchesKey)(keyData, "escape") || keyData === "\u0003") {
            if (this.onCancel) {
                this.onCancel();
            }
            return;
        }
        // Pass other keys to search input
        const prevValue = this.searchInput.getValue();
        this.searchInput.handleInput(keyData);
        const newValue = this.searchInput.getValue();
        if (prevValue !== newValue) {
            this.updateFilter();
        }
    }
    notifySelectionChange() {
        const item = this.filteredItems[this.selectedIndex];
        if (item && this.onSelectionChange) {
            this.onSelectionChange(item);
        }
    }
    getSelectedItem() {
        return this.filteredItems[this.selectedIndex] ?? null;
    }
}
exports.SearchableSelectList = SearchableSelectList;
SearchableSelectList.DESCRIPTION_LAYOUT_MIN_WIDTH = 40;
SearchableSelectList.DESCRIPTION_MIN_WIDTH = 12;
SearchableSelectList.DESCRIPTION_SPACING_WIDTH = 2;
// Keep a small right margin so we don't risk wrapping due to styling/terminal quirks.
SearchableSelectList.RIGHT_MARGIN_WIDTH = 2;
