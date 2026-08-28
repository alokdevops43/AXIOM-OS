/**
 * NEXUS OS — Window Manager System (Optimized Pass)
 * Features PointerEvents + rAF dragging/resizing batching, 4-corner snap tiling (NW, NE, SW, SE),
 * Error Boundary isolation, Z-stacking, and taskbar synchronization.
 */

import { OSBus } from "./events.js";
import { ASSETS } from "./assets.js";
import { ProcessManager } from "./process-manager.js";

export class WindowManager {
    constructor() {
        this.windows = new Map(); // id -> windowInstance
        this.activeWindowId = null;
        this.highestZ = 100;
        this.container = null;
        this.dockContainer = null;
        this.switcherContainer = null;
        this.switcherActive = false;
        this.switcherIndex = 0;
    }

    init() {
        this.container = document.getElementById("desktop-windows");
        this.dockContainer = document.getElementById("dock-items");
        this.switcherContainer = document.getElementById("switcher-modal");

        window.addEventListener("resize", () => this.handleViewportResize());
    }

    createWindow(options = {}) {
        const id = `win_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const appId = options.appId || "app";
        const title = options.title || "Application";
        const iconSvg = options.icon || ASSETS.icons[appId] || ASSETS.icons.fileText;

        const defaultWidth = options.width || Math.min(850, window.innerWidth - 60);
        const defaultHeight = options.height || Math.min(550, window.innerHeight - 120);

        const offset = (this.windows.size % 6) * 24;
        const initialX = options.x !== undefined ? options.x : Math.max(20, (window.innerWidth - defaultWidth) / 2 + offset);
        const initialY = options.y !== undefined ? options.y : Math.max(20, (window.innerHeight - defaultHeight) / 2 + offset);

        const winEl = document.createElement("div");
        winEl.id = id;
        winEl.className = "nexus-window";
        winEl.style.width = `${defaultWidth}px`;
        winEl.style.height = `${defaultHeight}px`;
        winEl.style.transform = `translate3d(${initialX}px, ${initialY}px, 0px)`;
        winEl.style.zIndex = ++this.highestZ;

        winEl.innerHTML = `
            <div class="window-header">
                <div class="window-title-group">
                    <span class="window-icon">${iconSvg}</span>
                    <span class="window-title">${title}</span>
                </div>
                <div class="window-controls">
                    <button class="win-btn win-minimize" title="Minimize" aria-label="Minimize">
                        <svg width="10" height="2" viewBox="0 0 10 2" fill="currentColor"><rect width="10" height="2" rx="1"/></svg>
                    </button>
                    <button class="win-btn win-maximize" title="Maximize" aria-label="Maximize">
                        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="1" y="1" width="8" height="8" rx="1"/></svg>
                    </button>
                    <button class="win-btn win-close" title="Close" aria-label="Close">
                        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5"><line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/></svg>
                    </button>
                </div>
            </div>
            <div class="window-body-container">
                <div class="window-body"></div>
                <div class="window-error-boundary" style="display:none;"></div>
            </div>

            <!-- 8-Axis Resize Handles -->
            <div class="win-resize-handle handle-n"></div>
            <div class="win-resize-handle handle-s"></div>
            <div class="win-resize-handle handle-e"></div>
            <div class="win-resize-handle handle-w"></div>
            <div class="win-resize-handle handle-nw"></div>
            <div class="win-resize-handle handle-ne"></div>
            <div class="win-resize-handle handle-sw"></div>
            <div class="win-resize-handle handle-se"></div>
        `;

        const instance = {
            id,
            appId,
            title,
            iconSvg,
            element: winEl,
            bodyElement: winEl.querySelector(".window-body"),
            errorBoundaryEl: winEl.querySelector(".window-error-boundary"),
            x: initialX,
            y: initialY,
            width: defaultWidth,
            height: defaultHeight,
            isMinimized: false,
            isMaximized: false,
            isSnapped: null, // 'left' | 'right' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
            prevState: null,
            onClose: options.onClose || null,
            appInstance: options.appInstance || null
        };

        this.container.appendChild(winEl);
        this.windows.set(id, instance);

        this.setupWindowEvents(instance);
        this.focusWindow(id);
        this.syncDock();

        OSBus.emit("window:created", { instance });
        return instance;
    }

    setupWindowEvents(win) {
        const header = win.element.querySelector(".window-header");
        const minBtn = win.element.querySelector(".win-minimize");
        const maxBtn = win.element.querySelector(".win-maximize");
        const closeBtn = win.element.querySelector(".win-close");

        win.element.addEventListener("pointerdown", () => this.focusWindow(win.id));

        minBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.minimizeWindow(win.id);
        });

        maxBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.toggleMaximize(win.id);
        });

        closeBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.closeWindow(win.id);
        });

        header.addEventListener("dblclick", (e) => {
            if (e.target.closest(".window-controls")) return;
            this.toggleMaximize(win.id);
        });

        // PointerEvent Dragging & Resizing
        this.setupPointerDragging(win, header);
        this.setupPointerResizing(win);
    }

    // PointerEvents Dragging with rAF Batching
    setupPointerDragging(win, handle) {
        let isDragging = false;
        let startX = 0, startY = 0;
        let winStartX = 0, winStartY = 0;
        let pendingX = 0, pendingY = 0;
        let rafId = null;

        const onPointerDown = (e) => {
            if (e.button !== 0 || win.isMaximized || e.target.closest(".window-controls")) return;
            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
            winStartX = win.x;
            winStartY = win.y;

            win.element.classList.add("dragging");
            handle.setPointerCapture(e.pointerId);

            handle.addEventListener("pointermove", onPointerMove);
            handle.addEventListener("pointerup", onPointerUp);

            if (win.isSnapped) {
                win.isSnapped = null;
                win.element.classList.remove("snapped-left", "snapped-right", "snapped-nw", "snapped-ne", "snapped-sw", "snapped-se");
            }
        };

        const onPointerMove = (e) => {
            if (!isDragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;

            pendingX = winStartX + dx;
            pendingY = Math.max(0, Math.min(winStartY + dy, window.innerHeight - 80));

            if (!rafId) {
                rafId = requestAnimationFrame(() => {
                    win.x = pendingX;
                    win.y = pendingY;
                    win.element.style.transform = `translate3d(${pendingX}px, ${pendingY}px, 0px)`;
                    rafId = null;
                });
            }

            // Snap edge detection
            const snapType = this.detectSnapType(e.clientX, e.clientY);
            if (snapType) this.showSnapPreview(snapType);
            else this.hideSnapPreview();
        };

        const onPointerUp = (e) => {
            if (!isDragging) return;
            isDragging = false;
            win.element.classList.remove("dragging");

            try { handle.releasePointerCapture(e.pointerId); } catch {}
            handle.removeEventListener("pointermove", onPointerMove);
            handle.removeEventListener("pointerup", onPointerUp);

            const snapType = this.detectSnapType(e.clientX, e.clientY);
            if (snapType) {
                this.snapWindow(win.id, snapType);
            }
            this.hideSnapPreview();
        };

        handle.addEventListener("pointerdown", onPointerDown);
    }

    // PointerEvents Resizing with rAF Batching
    setupPointerResizing(win) {
        const handles = win.element.querySelectorAll(".win-resize-handle");

        handles.forEach(h => {
            h.addEventListener("pointerdown", (e) => {
                if (win.isMaximized) return;
                e.stopPropagation();
                e.preventDefault();

                const direction = h.className.split(" ").find(c => c.startsWith("handle-")).replace("handle-", "");
                const startMouseX = e.clientX;
                const startMouseY = e.clientY;
                const startX = win.x;
                const startY = win.y;
                const startW = win.width;
                const startH = win.height;

                let rafId = null;
                let pendingW = startW, pendingH = startH, pendingX = startX, pendingY = startY;

                h.setPointerCapture(e.pointerId);

                const onPointerMove = (pe) => {
                    const dx = pe.clientX - startMouseX;
                    const dy = pe.clientY - startMouseY;

                    const minW = 320, minH = 200;
                    let newW = startW, newH = startH, newX = startX, newY = startY;

                    if (direction.includes("e")) newW = Math.max(minW, startW + dx);
                    if (direction.includes("s")) newH = Math.max(minH, startH + dy);
                    if (direction.includes("w")) {
                        const calculatedW = startW - dx;
                        if (calculatedW >= minW) { newW = calculatedW; newX = startX + dx; }
                    }
                    if (direction.includes("n")) {
                        const calculatedH = startH - dy;
                        if (calculatedH >= minH) { newH = calculatedH; newY = startY + dy; }
                    }

                    pendingW = newW; pendingH = newH; pendingX = newX; pendingY = newY;

                    if (!rafId) {
                        rafId = requestAnimationFrame(() => {
                            win.width = pendingW; win.height = pendingH; win.x = pendingX; win.y = pendingY;
                            win.element.style.width = `${pendingW}px`;
                            win.element.style.height = `${pendingH}px`;
                            win.element.style.transform = `translate3d(${pendingX}px, ${pendingY}px, 0px)`;
                            rafId = null;
                        });
                    }
                };

                const onPointerUp = () => {
                    try { h.releasePointerCapture(e.pointerId); } catch {}
                    h.removeEventListener("pointermove", onPointerMove);
                    h.removeEventListener("pointerup", onPointerUp);
                };

                h.addEventListener("pointermove", onPointerMove);
                h.addEventListener("pointerup", onPointerUp);
            });
        });
    }

    // 4-Corner & Edge Snap Detection
    detectSnapType(mouseX, mouseY) {
        const threshold = 12;
        const screenW = window.innerWidth;
        const screenH = window.innerHeight;

        const isLeft = mouseX <= threshold;
        const isRight = mouseX >= screenW - threshold;
        const isTop = mouseY <= threshold;
        const isBottom = mouseY >= screenH - 60 - threshold;

        if (isLeft && isTop) return "top-left";
        if (isRight && isTop) return "top-right";
        if (isLeft && isBottom) return "bottom-left";
        if (isRight && isBottom) return "bottom-right";
        if (isLeft) return "left";
        if (isRight) return "right";

        return null;
    }

    snapWindow(id, snapType) {
        const win = this.windows.get(id);
        if (!win) return;

        win.isSnapped = snapType;
        win.element.classList.remove("snapped-left", "snapped-right", "snapped-nw", "snapped-ne", "snapped-sw", "snapped-se");
        win.element.classList.add(`snapped-${snapType}`);

        const screenW = window.innerWidth;
        const screenH = window.innerHeight - 60;
        const halfW = screenW / 2;
        const halfH = screenH / 2;

        switch (snapType) {
            case "left": win.x = 0; win.y = 0; win.width = halfW; win.height = screenH; break;
            case "right": win.x = halfW; win.y = 0; win.width = halfW; win.height = screenH; break;
            case "top-left": win.x = 0; win.y = 0; win.width = halfW; win.height = halfH; break;
            case "top-right": win.x = halfW; win.y = 0; win.width = halfW; win.height = halfH; break;
            case "bottom-left": win.x = 0; win.y = halfH; win.width = halfW; win.height = halfH; break;
            case "bottom-right": win.x = halfW; win.y = halfH; win.width = halfW; win.height = halfH; break;
        }

        win.element.style.width = `${win.width}px`;
        win.element.style.height = `${win.height}px`;
        win.element.style.transform = `translate3d(${win.x}px, ${win.y}px, 0px)`;
    }

    showSnapPreview(snapType) {
        let preview = document.getElementById("snap-preview");
        if (!preview) {
            preview = document.createElement("div");
            preview.id = "snap-preview";
            preview.className = "snap-preview";
            document.body.appendChild(preview);
        }
        preview.className = `snap-preview snap-preview-${snapType} active`;
    }

    hideSnapPreview() {
        const preview = document.getElementById("snap-preview");
        if (preview) preview.classList.remove("active");
    }

    focusWindow(id) {
        const win = this.windows.get(id);
        if (!win) return;

        if (this.activeWindowId === id && !win.isMinimized) return;

        this.windows.forEach(w => w.element.classList.remove("active"));
        win.isMinimized = false;
        win.element.style.display = "flex";
        win.element.classList.remove("minimized");
        win.element.classList.add("active");
        win.element.style.zIndex = ++this.highestZ;

        this.activeWindowId = id;
        this.syncDock();
        OSBus.emit("window:focused", { win });
    }

    minimizeWindow(id) {
        const win = this.windows.get(id);
        if (!win) return;

        win.isMinimized = true;
        win.element.classList.add("minimized");
        win.element.classList.remove("active");

        if (this.activeWindowId === id) {
            this.activeWindowId = null;
            const remaining = Array.from(this.windows.values())
                .filter(w => !w.isMinimized)
                .sort((a, b) => parseInt(b.element.style.zIndex) - parseInt(a.element.style.zIndex));
            if (remaining.length > 0) this.focusWindow(remaining[0].id);
        }

        this.syncDock();
        OSBus.emit("window:minimized", { win });
    }

    toggleMaximize(id) {
        const win = this.windows.get(id);
        if (!win) return;

        if (win.isMaximized) {
            win.isMaximized = false;
            win.element.classList.remove("maximized");
            if (win.prevState) {
                win.x = win.prevState.x; win.y = win.prevState.y;
                win.width = win.prevState.width; win.height = win.prevState.height;
                win.element.style.width = `${win.width}px`;
                win.element.style.height = `${win.height}px`;
                win.element.style.transform = `translate3d(${win.x}px, ${win.y}px, 0px)`;
            }
        } else {
            win.prevState = { x: win.x, y: win.y, width: win.width, height: win.height };
            win.isMaximized = true;
            win.isSnapped = null;
            win.element.classList.remove("snapped-left", "snapped-right");
            win.element.classList.add("maximized");
        }
        this.focusWindow(id);
    }

    closeWindow(id) {
        const win = this.windows.get(id);
        if (!win) return;

        if (win.onClose) {
            try { win.onClose(); } catch (err) { console.error(err); }
        }

        ProcessManager.terminateByWindow(id);

        if (win.element.parentNode) {
            win.element.parentNode.removeChild(win.element);
        }

        this.windows.delete(id);

        if (this.activeWindowId === id) {
            this.activeWindowId = null;
            const remaining = Array.from(this.windows.values())
                .filter(w => !w.isMinimized)
                .sort((a, b) => parseInt(b.element.style.zIndex) - parseInt(a.element.style.zIndex));
            if (remaining.length > 0) this.focusWindow(remaining[0].id);
        }

        this.syncDock();
        OSBus.emit("window:closed", { id });
    }

    // Application Error Boundary UI Isolation
    showWindowErrorBoundary(winId, error) {
        const win = this.windows.get(winId);
        if (!win) return;

        win.bodyElement.style.display = "none";
        win.errorBoundaryEl.style.display = "flex";

        win.errorBoundaryEl.innerHTML = `
            <div class="error-boundary-box">
                <div class="error-icon">⚠️</div>
                <div class="error-title">APPLICATION ERROR</div>
                <div class="error-msg">${win.title} encountered an unexpected error.</div>
                <div class="error-detail">${error.message || error}</div>
                <div class="error-actions">
                    <button class="err-btn btn-restart">Restart Application</button>
                    <button class="err-btn btn-close-win">Close Window</button>
                </div>
            </div>
        `;

        win.errorBoundaryEl.querySelector(".btn-restart").onclick = () => {
            win.errorBoundaryEl.style.display = "none";
            win.bodyElement.style.display = "block";
            this.closeWindow(winId);
            OSBus.emit("app:relaunch", { appId: win.appId });
        };

        win.errorBoundaryEl.querySelector(".btn-close-win").onclick = () => {
            this.closeWindow(winId);
        };
    }

    syncDock() {
        if (!this.dockContainer) return;
        const dockItems = this.dockContainer.querySelectorAll(".dock-item[data-app]");

        dockItems.forEach(item => {
            const appId = item.getAttribute("data-app");
            const runningWins = Array.from(this.windows.values()).filter(w => w.appId === appId);

            item.classList.toggle("running", runningWins.length > 0);
            item.classList.toggle("active", runningWins.some(w => w.id === this.activeWindowId && !w.isMinimized));
        });
    }

    handleViewportResize() {
        this.windows.forEach(win => {
            if (win.isMaximized) return;
            if (win.x + win.width > window.innerWidth) {
                win.x = Math.max(0, window.innerWidth - win.width);
                win.element.style.transform = `translate3d(${win.x}px, ${win.y}px, 0px)`;
            }
        });
    }

    // --- Alt + Tab Window Switcher ---
    showSwitcher() {
        const openWins = Array.from(this.windows.values()).filter(w => !w.isMinimized);
        if (openWins.length === 0) return;

        this.switcherActive = true;
        this.switcherIndex = 0;
        this.renderSwitcherCards(openWins);
        if (this.switcherContainer) this.switcherContainer.classList.add("active");
    }

    cycleSwitcher(reverse = false) {
        const openWins = Array.from(this.windows.values()).filter(w => !w.isMinimized);
        if (openWins.length === 0) return;

        if (reverse) {
            this.switcherIndex = (this.switcherIndex - 1 + openWins.length) % openWins.length;
        } else {
            this.switcherIndex = (this.switcherIndex + 1) % openWins.length;
        }
        this.updateSwitcherSelection(openWins);
    }

    hideSwitcher() {
        if (!this.switcherActive) return;
        this.switcherActive = false;
        if (this.switcherContainer) this.switcherContainer.classList.remove("active");

        const openWins = Array.from(this.windows.values()).filter(w => !w.isMinimized);
        if (openWins[this.switcherIndex]) {
            this.focusWindow(openWins[this.switcherIndex].id);
        }
    }

    renderSwitcherCards(wins) {
        if (!this.switcherContainer) return;
        const list = this.switcherContainer.querySelector(".switcher-list");
        if (!list) return;

        list.innerHTML = wins.map((w, idx) => `
            <div class="switcher-card ${idx === this.switcherIndex ? "selected" : ""}" data-id="${w.id}">
                <div class="switcher-icon">${w.iconSvg}</div>
                <div class="switcher-title">${w.title}</div>
            </div>
        `).join("");
    }

    updateSwitcherSelection(wins) {
        if (!this.switcherContainer) return;
        const cards = this.switcherContainer.querySelectorAll(".switcher-card");
        cards.forEach((card, idx) => {
            card.classList.toggle("selected", idx === this.switcherIndex);
        });
    }
}

export const WM = new WindowManager();
