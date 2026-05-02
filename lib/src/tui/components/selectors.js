"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSearchableSelectList = createSearchableSelectList;
exports.createFilterableSelectList = createFilterableSelectList;
exports.createSettingsList = createSettingsList;
const pi_tui_1 = require("@mariozechner/pi-tui");
const theme_js_1 = require("../theme/theme.js");
const filterable_select_list_js_1 = require("./filterable-select-list.js");
const searchable_select_list_js_1 = require("./searchable-select-list.js");
function createSearchableSelectList(items, maxVisible = 7) {
    return new searchable_select_list_js_1.SearchableSelectList(items, maxVisible, theme_js_1.searchableSelectListTheme);
}
function createFilterableSelectList(items, maxVisible = 7) {
    return new filterable_select_list_js_1.FilterableSelectList(items, maxVisible, theme_js_1.filterableSelectListTheme);
}
function createSettingsList(items, onChange, onCancel, maxVisible = 7) {
    return new pi_tui_1.SettingsList(items, maxVisible, theme_js_1.settingsListTheme, onChange, onCancel);
}
