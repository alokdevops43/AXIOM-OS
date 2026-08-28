/**
 * NEXUS OS — Session Persistence & Restoration Engine
 * Persists open applications, window bounds, active workspace, and layout options
 * so the desktop state is restored cleanly upon reload.
 */

import { Storage } from "./storage.js";
import { WM } from "./window-manager.js";
import { Workspaces } from "./workspaces.js";
import { ProcessManager } from "./process-manager.js";
import { OSBus } from "./events.js";
import { notify } from "./notifications.js";

class SessionEngine {
    constructor() {
        this.enabled = true;
        this.saveTimer = null;
    }

    async init() {
        this.enabled = await Storage.getSetting("restoreSession", true);
        if (this.enabled) {
            this.setupAutoSave();
        }
    }

    async setSessionRestorationEnabled(enable) {
        this.enabled = enable;
        await Storage.saveSetting("restoreSession", enable);
    }

    async saveSession() {
        if (!this.enabled) return;

        const openWindows = Array.from(WM.windows.values()).map(w => {
            const proc = ProcessManager.getProcessByWindow(w.id);
            return {
                appId: w.appId,
                title: w.title,
                x: w.x,
                y: w.y,
                width: w.width,
                height: w.height,
                isMaximized: w.isMaximized,
                isMinimized: w.isMinimized,
                isSnapped: w.isSnapped,
                workspaceId: proc ? proc.workspaceId : "ws_1"
            };
        });

        const sessionData = {
            activeWorkspaceId: Workspaces.activeWorkspaceId,
            windows: openWindows,
            timestamp: Date.now()
        };

        await Storage.saveSetting("os_session", sessionData);
    }

    async restoreSession(kernelLaunchAppCallback) {
        if (!this.enabled) return false;

        const session = await Storage.getSetting("os_session", null);
        if (!session || !session.windows || session.windows.length === 0) return false;

        console.log("[SessionEngine] Restoring previous desktop session...", session);

        // Restore Workspace
        if (session.activeWorkspaceId) {
            Workspaces.switchWorkspace(session.activeWorkspaceId);
        }

        // Restore Windows
        for (const wData of session.windows) {
            if (typeof kernelLaunchAppCallback === "function") {
                const appInstance = kernelLaunchAppCallback(wData.appId);
                if (appInstance && appInstance.windowInstance) {
                    const win = appInstance.windowInstance;
                    win.x = wData.x;
                    win.y = wData.y;
                    win.width = wData.width;
                    win.height = wData.height;
                    win.element.style.width = `${win.width}px`;
                    win.element.style.height = `${win.height}px`;
                    win.element.style.transform = `translate3d(${win.x}px, ${win.y}px, 0px)`;

                    if (wData.isMaximized) WM.toggleMaximize(win.id);
                    if (wData.isMinimized) WM.minimizeWindow(win.id);
                    if (wData.isSnapped) WM.snapWindow(win.id, wData.isSnapped);

                    Workspaces.moveWindowToWorkspace(win.id, wData.workspaceId || "ws_1");
                }
            }
        }

        notify("Previous desktop session restored", "info");
        return true;
    }

    setupAutoSave() {
        const triggerDebouncedSave = () => {
            if (this.saveTimer) clearTimeout(this.saveTimer);
            this.saveTimer = setTimeout(() => this.saveSession(), 1000);
        };

        OSBus.on("window:created", triggerDebouncedSave);
        OSBus.on("window:closed", triggerDebouncedSave);
        OSBus.on("window:focused", triggerDebouncedSave);
        OSBus.on("window:minimized", triggerDebouncedSave);
        OSBus.on("workspace:changed", triggerDebouncedSave);
    }
}

export const Session = new SessionEngine();
