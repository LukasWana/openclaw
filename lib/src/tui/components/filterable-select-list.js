"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.FilterableSelectList = void 0;
const pi_tui_1 = require("@mariozechner/pi-tui");
const chalk_1 = __importDefault(require("chalk"));
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const fuzzy_filter_js_1 = require("./fuzzy-filter.js");
/**
 * Combines text input filtering with a select list.
 * User types to filter, arrows/j/k to navigate, Enter to select, Escape to clear/cancel.
 */
class FilterableSelectList {
    constructor(items, maxVisible, theme) {
        this.filterText = "";
        this.allItems = (0, fuzzy_filter_js_1.prepareSearchItems)(items);
        this.maxVisible = maxVisible;
        this.theme = theme;
        this.input = new pi_tui_1.Input();
        this.selectList = new pi_tui_1.SelectList(this.allItems, maxVisible, theme);
    }
    applyFilter() {
        const queryLower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(this.filterText);
        if (!queryLower.trim()) {
            this.selectList = new pi_tui_1.SelectList(this.allItems, this.maxVisible, this.theme);
            return;
        }
        const filtered = (0, fuzzy_filter_js_1.fuzzyFilterLower)(this.allItems, queryLower);
        this.selectList = new pi_tui_1.SelectList(filtered, this.maxVisible, this.theme);
    }
    invalidate() {
        this.input.invalidate();
        this.selectList.invalidate();
    }
    render(width) {
        const lines = [];
        // Filter input row
        const filterLabel = this.theme.filterLabel("Filter: ");
        const inputLines = this.input.render(width - 8);
        const inputText = inputLines[0] ?? "";
        lines.push(filterLabel + inputText);
        // Separator
        lines.push(chalk_1.default.dim("─".repeat(Math.max(0, width))));
        // Select list
        const listLines = this.selectList.render(width);
        lines.push(...listLines);
        return lines;
    }
    handleInput(keyData) {
        const allowVimNav = !this.filterText.trim();
        // Navigation: arrows, vim j/k, or ctrl+p/ctrl+n
        if ((0, pi_tui_1.matchesKey)(keyData, "up") ||
            (0, pi_tui_1.matchesKey)(keyData, "ctrl+p") ||
            (allowVimNav && keyData === "k")) {
            this.selectList.handleInput("\x1b[A");
            return;
        }
        if ((0, pi_tui_1.matchesKey)(keyData, "down") ||
            (0, pi_tui_1.matchesKey)(keyData, "ctrl+n") ||
            (allowVimNav && keyData === "j")) {
            this.selectList.handleInput("\x1b[B");
            return;
        }
        // Enter selects
        if ((0, pi_tui_1.matchesKey)(keyData, "enter")) {
            const selected = this.selectList.getSelectedItem();
            if (selected) {
                this.onSelect?.(selected);
            }
            return;
        }
        // Escape: clear filter or cancel
        if ((0, pi_tui_1.matchesKey)(keyData, "escape") || keyData === "\u0003") {
            if (this.filterText) {
                this.filterText = "";
                this.input.setValue("");
                this.applyFilter();
            }
            else {
                this.onCancel?.();
            }
            return;
        }
        // All other input goes to filter
        const prevValue = this.input.getValue();
        this.input.handleInput(keyData);
        const newValue = this.input.getValue();
        if (newValue !== prevValue) {
            this.filterText = newValue;
            this.applyFilter();
        }
    }
    getSelectedItem() {
        return this.selectList.getSelectedItem();
    }
    getFilterText() {
        return this.filterText;
    }
}
exports.FilterableSelectList = FilterableSelectList;
