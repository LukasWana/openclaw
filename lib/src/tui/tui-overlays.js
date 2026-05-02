"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createOverlayHandlers = createOverlayHandlers;
function createOverlayHandlers(host, fallbackFocus) {
    const openOverlay = (component) => {
        host.showOverlay(component);
    };
    const closeOverlay = () => {
        if (host.hasOverlay()) {
            host.hideOverlay();
            return;
        }
        host.setFocus(fallbackFocus);
    };
    return { openOverlay, closeOverlay };
}
