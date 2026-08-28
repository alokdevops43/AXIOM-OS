/**
 * NEXUS OS — Virtual Desktops / Workspaces Engine
 * Manages multiple virtual desktops, window assignment, workspace switching,
 * and hotkeys (Ctrl + 1/2/3/4).
 */

import { OSBus } from "./events.js";
import { WM } from "./window-manager.js";
import { ProcessManager } from "./process-manager.js";

class WorkspaceEngine {
    constructor() {
        this.workspaces = [
            { id: "ws_1", name: "Development", key: "1" },
            { id: "ws_2", name: "Media", key: "2" },
            { id: "ws_3", name: "Personal", key: "3" },
            { id: "ws_4", name: "Research", key: "4" }
        ];
        this.activeWorkspaceId = "ws_1";
    }

    init() {
        this.applyWorkspaceVisibility();
        this.renderWorkspaceUI();
    }

    switchWorkspace(workspaceId) {
        const target = this.workspaces.find(w => w.id === workspaceId);
        if (!target || this.activeWorkspaceId === workspaceId) return;

        this.activeWorkspaceId = workspaceId;
        this.applyWorkspaceVisibility();
        this.renderWorkspaceUI();

        OSBus.emit("workspace:changed", { activeWorkspaceId: this.activeWorkspaceId, workspace: target });
    }

    applyWorkspaceVisibility() {
        WM.windows.forEach(win => {
            const proc = ProcessManager.getProcessByWindow(win.id);
            const wsId = proc ? proc.workspaceId : "ws_1";

            if (wsId === this.activeWorkspaceId) {
                if (!win.isMinimized) {
                    win.element.style.display = "flex";
                }
            } else {
                win.element.style.display = "none";
            }
        });
    }

    moveWindowToWorkspace(windowId, targetWorkspaceId) {
        const proc = ProcessManager.getProcessByWindow(windowId);
        if (proc) {
            proc.workspaceId = targetWorkspaceId;
            this.applyWorkspaceVisibility();
            OSBus.emit("workspace:windowMoved", { windowId, targetWorkspaceId });
        }
    }

    renderWorkspaceUI() {
        const container = document.getElementById("tray-workspaces");
        if (!container) return;

        container.innerHTML = this.workspaces.map(ws => `
            <button class="ws-pill ${ws.id === this.activeWorkspaceId ? "active" : ""}" data-ws="${ws.id}" title="${ws.name} (Ctrl+${ws.key})">
                ${ws.key}
            </button>
        `).join("");

        container.querySelectorAll(".ws-pill").forEach(btn => {
            btn.addEventListener("click", () => {
                this.switchWorkspace(btn.getAttribute("data-ws"));
            });
        });
    }

    getWorkspaces() {
        return this.workspaces;
    }
}

export const Workspaces = new WorkspaceEngine();
