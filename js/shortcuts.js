/**
 * NEXUS OS — Centralized Keyboard Shortcut Router
 * Captures global OS hotkeys safely without disrupting editable text elements.
 */

import { WM } from "./window-manager.js";
import { OSBus } from "./events.js";
import { Workspaces } from "./workspaces.js";
import { VFSHistory } from "./vfs-history.js";
import { FPSMonitor } from "./fps-monitor.js";

class ShortcutEngine {
    constructor() {
        this.isAltPressed = false;
    }

    init() {
        document.addEventListener("keydown", (e) => this.handleKeyDown(e));
        document.addEventListener("keyup", (e) => this.handleKeyUp(e));
    }

    isEditingText() {
        const active = document.activeElement;
        if (!active) return false;
        const tag = active.tagName.toLowerCase();
        return tag === "input" || tag === "textarea" || tag === "select" || active.isContentEditable;
    }

    handleKeyDown(e) {
        if (e.key === "Alt") this.isAltPressed = true;

        // --- Alt + Tab Window Switcher ---
        if (e.altKey && e.key === "Tab") {
            e.preventDefault();
            if (!WM.switcherActive) WM.showSwitcher();
            else WM.cycleSwitcher(e.shiftKey);
            return;
        }

        const inInput = this.isEditingText();

        // --- Escape Key ---
        if (e.key === "Escape") {
            OSBus.emit("shortcut:escape");
            return;
        }

        // --- Ctrl + 1/2/3/4: Workspace Switching ---
        if ((e.ctrlKey || e.metaKey) && ["1", "2", "3", "4"].includes(e.key) && !inInput) {
            e.preventDefault();
            Workspaces.switchWorkspace(`ws_${e.key}`);
            return;
        }

        // --- Ctrl + Shift + D: Developer FPS HUD Toggle ---
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "d") {
            e.preventDefault();
            FPSMonitor.toggle();
            return;
        }

        // --- Ctrl + Z / Ctrl + Shift + Z: VFS Undo / Redo ---
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !inInput) {
            e.preventDefault();
            if (e.shiftKey) VFSHistory.redo();
            else VFSHistory.undo();
            return;
        }

        // --- Ctrl + K: Advanced Command Palette ---
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
            e.preventDefault();
            OSBus.emit("shortcut:launcher");
            return;
        }

        // --- Ctrl + Shift + T: Terminal ---
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "t") {
            e.preventDefault();
            OSBus.emit("shortcut:terminal");
            return;
        }

        // --- Ctrl + E: File Explorer ---
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "e" && !inInput) {
            e.preventDefault();
            OSBus.emit("shortcut:explorer");
            return;
        }

        // --- Ctrl + S: Save in Active Window ---
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
            e.preventDefault();
            OSBus.emit("shortcut:save");
            return;
        }
    }

    handleKeyUp(e) {
        if (e.key === "Alt") {
            this.isAltPressed = false;
            if (WM.switcherActive) WM.hideSwitcher();
        }
    }
}

export const Shortcuts = new ShortcutEngine();
