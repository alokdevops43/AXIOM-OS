/**
 * NEXUS OS — System Kernel (Advanced Optimization Pass)
 * Central coordinator powering subsystem bootstrapping, process spawning,
 * workspace management, session restoration, command palette, and desktop UI.
 */

import { BootSequence } from "./boot.js";
import { Theme } from "./theme.js";
import { VFS } from "./filesystem.js";
import { Notifications, notify } from "./notifications.js";
import { WM } from "./window-manager.js";
import { Shortcuts } from "./shortcuts.js";
import { Workspaces } from "./workspaces.js";
import { ProcessManager } from "./process-manager.js";
import { Session } from "./session.js";
import { FPSMonitor } from "./fps-monitor.js";
import { OSBus } from "./events.js";
import { ASSETS } from "./assets.js";

// App Launchers
import { launchTerminal } from "./apps/terminal.js";
import { launchExplorer } from "./apps/explorer.js";
import { launchEditor } from "./apps/editor.js";
import { launchNotes } from "./apps/notes.js";
import { launchGallery } from "./apps/gallery.js";
import { launchMusic } from "./apps/music.js";
import { launchVideo } from "./apps/video.js";
import { launchCalculator } from "./apps/calculator.js";
import { launchSettings } from "./apps/settings.js";
import { launchSystemMonitor } from "./apps/sysmon.js";

class KernelEngine {
    constructor() {
        this.apps = new Map();
    }

    async boot() {
        console.log("[Kernel] Initializing NEXUS OS Kernel Subsystems...");

        // 1. Theme Subsystem
        await Theme.init();

        // 2. Storage & VFS Subsystem
        await VFS.init();

        // 3. Notifications Subsystem
        Notifications.init();

        // 4. Window Manager
        WM.init();

        // 5. Global Hotkeys
        Shortcuts.init();

        // 6. Workspaces Subsystem
        Workspaces.init();

        // 7. FPS & Developer HUD
        FPSMonitor.init();

        // 8. Session Engine
        await Session.init();

        // 9. Register Applications
        this.registerApplications();

        // 10. Render Desktop UI
        this.renderDesktopUI();

        // 11. Execute 3D Boot Sequence & Disposal
        const bootSeq = new BootSequence();
        await bootSeq.run();

        // 12. Attempt Session Restoration
        const restored = await Session.restoreSession((appId, ...args) => this.launchApp(appId, ...args));

        if (!restored) {
            notify("NEXUS OS Boot Sequence Complete. System Online.", "success", 4000);
        }
    }

    registerApplications() {
        this.apps.set("terminal", { id: "terminal", title: "Terminal", icon: ASSETS.icons.terminal, launch: launchTerminal });
        this.apps.set("explorer", { id: "explorer", title: "Files", icon: ASSETS.icons.explorer, launch: launchExplorer });
        this.apps.set("editor", { id: "editor", title: "Code Editor", icon: ASSETS.icons.editor, launch: launchEditor });
        this.apps.set("notes", { id: "notes", title: "Notes", icon: ASSETS.icons.notes, launch: launchNotes });
        this.apps.set("gallery", { id: "gallery", title: "Gallery", icon: ASSETS.icons.gallery, launch: launchGallery });
        this.apps.set("music", { id: "music", title: "Music", icon: ASSETS.icons.music, launch: launchMusic });
        this.apps.set("video", { id: "video", title: "Cinema", icon: ASSETS.icons.video, launch: launchVideo });
        this.apps.set("calculator", { id: "calculator", title: "Calculator", icon: ASSETS.icons.calculator, launch: launchCalculator });
        this.apps.set("sysmon", { id: "sysmon", title: "System Monitor", icon: ASSETS.icons.sysmon, launch: launchSystemMonitor });
        this.apps.set("settings", { id: "settings", title: "Settings", icon: ASSETS.icons.settings, launch: launchSettings });
    }

    renderDesktopUI() {
        this.renderDesktopIcons();
        this.renderDock();
        this.startClock();
        this.setupCommandPalette();
        this.setupDesktopContextMenu();
        this.setupShortcutBus();
    }

    renderDesktopIcons() {
        const grid = document.getElementById("desktop-icons");
        if (!grid) return;

        grid.innerHTML = Array.from(this.apps.values()).map(app => `
            <div class="desktop-icon" data-app="${app.id}">
                <div class="icon-img">${app.icon}</div>
                <div class="icon-label">${app.title}</div>
            </div>
        `).join("");

        grid.querySelectorAll(".desktop-icon").forEach(iconEl => {
            const appId = iconEl.getAttribute("data-app");
            iconEl.addEventListener("dblclick", () => this.launchApp(appId));
        });
    }

    renderDock() {
        const dockItemsContainer = document.getElementById("dock-items");
        if (!dockItemsContainer) return;

        dockItemsContainer.innerHTML = Array.from(this.apps.values()).map(app => `
            <button class="dock-item" data-app="${app.id}" title="${app.title}" aria-label="${app.title}">
                ${app.icon}
            </button>
        `).join("");

        dockItemsContainer.querySelectorAll(".dock-item").forEach(item => {
            const appId = item.getAttribute("data-app");
            item.addEventListener("click", () => {
                const runningWins = Array.from(WM.windows.values()).filter(w => w.appId === appId);
                if (runningWins.length === 0) {
                    this.launchApp(appId);
                } else {
                    const activeWin = runningWins.find(w => w.id === WM.activeWindowId && !w.isMinimized);
                    if (activeWin) {
                        WM.minimizeWindow(activeWin.id);
                    } else {
                        WM.focusWindow(runningWins[0].id);
                    }
                }
            });
        });

        const launcherBtn = document.getElementById("dock-launcher-btn");
        if (launcherBtn) {
            launcherBtn.addEventListener("click", () => this.toggleLauncher());
        }
    }

    startClock() {
        const timeEl = document.getElementById("tray-time");
        const dateEl = document.getElementById("tray-date");

        const updateTime = () => {
            const now = new Date();
            if (timeEl) timeEl.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
            if (dateEl) dateEl.textContent = now.toLocaleDateString([], { month: "short", day: "numeric" });
        };

        updateTime();
        setInterval(updateTime, 1000);
    }

    // Multi-Category Command Palette (Ctrl+K)
    setupCommandPalette() {
        const modal = document.getElementById("launcher-modal");
        const searchInput = document.getElementById("launcher-search");
        const grid = document.getElementById("launcher-grid");

        if (!modal || !grid) return;

        const systemActions = [
            { id: "action_theme_dark", type: "system", title: "Theme: Switch to Dark Cyberpunk", execute: () => Theme.setTheme("dark") },
            { id: "action_theme_light", type: "system", title: "Theme: Switch to Minimal Light", execute: () => Theme.setTheme("light") },
            { id: "action_theme_oled", type: "system", title: "Theme: Switch to OLED Midnight", execute: () => Theme.setTheme("minimal") },
            { id: "action_ws_1", type: "system", title: "Workspace: Switch to Development (Ctrl+1)", execute: () => Workspaces.switchWorkspace("ws_1") },
            { id: "action_ws_2", type: "system", title: "Workspace: Switch to Media (Ctrl+2)", execute: () => Workspaces.switchWorkspace("ws_2") },
            { id: "action_sysmon", type: "system", title: "System: Open System Monitor", execute: () => this.launchApp("sysmon") },
            { id: "action_vfs_reset", type: "system", title: "System: Reset Virtual Filesystem", execute: () => VFS.resetFS() }
        ];

        const renderCommandPalette = async (query = "") => {
            const q = query.toLowerCase().trim();

            // 1. Applications
            const matchedApps = Array.from(this.apps.values()).filter(app => 
                app.title.toLowerCase().includes(q)
            );

            // 2. System Commands
            const matchedActions = systemActions.filter(act => 
                act.title.toLowerCase().includes(q)
            );

            // 3. VFS Files & Folders
            let matchedFiles = [];
            if (q.length >= 2) {
                try {
                    matchedFiles = await VFS.searchNodes(q, "/NEXUS");
                } catch {}
            }

            let html = "";

            if (matchedApps.length > 0) {
                html += `<div class="cmd-category-title">APPLICATIONS</div><div class="cmd-category-grid">`;
                html += matchedApps.map(app => `
                    <div class="launcher-card" data-app="${app.id}">
                        <div class="launcher-card-icon">${app.icon}</div>
                        <div class="launcher-card-title">${app.title}</div>
                    </div>
                `).join("");
                html += `</div>`;
            }

            if (matchedActions.length > 0) {
                html += `<div class="cmd-category-title">SYSTEM COMMANDS</div><div class="cmd-list">`;
                html += matchedActions.map(act => `
                    <div class="cmd-list-item" data-action="${act.id}">
                        <span class="cmd-item-icon">⚡</span>
                        <span class="cmd-item-title">${act.title}</span>
                    </div>
                `).join("");
                html += `</div>`;
            }

            if (matchedFiles.length > 0) {
                html += `<div class="cmd-category-title">VFS FILES & FOLDERS</div><div class="cmd-list">`;
                html += matchedFiles.slice(0, 6).map(f => `
                    <div class="cmd-list-item" data-vfs="${f.path}" data-type="${f.type}">
                        <span class="cmd-item-icon">${f.type === "folder" ? "📁" : "📄"}</span>
                        <span class="cmd-item-title">${f.path}</span>
                    </div>
                `).join("");
                html += `</div>`;
            }

            if (!html) {
                html = `<div class="cmd-empty">No applications, commands, or files found</div>`;
            }

            grid.innerHTML = html;

            // Bind Clicks
            grid.querySelectorAll(".launcher-card").forEach(card => {
                card.onclick = () => {
                    this.launchApp(card.getAttribute("data-app"));
                    this.hideLauncher();
                };
            });

            grid.querySelectorAll(".cmd-list-item[data-action]").forEach(item => {
                item.onclick = () => {
                    const actionId = item.getAttribute("data-action");
                    const targetAct = systemActions.find(a => a.id === actionId);
                    if (targetAct) targetAct.execute();
                    this.hideLauncher();
                };
            });

            grid.querySelectorAll(".cmd-list-item[data-vfs]").forEach(item => {
                item.onclick = () => {
                    const path = item.getAttribute("data-vfs");
                    const type = item.getAttribute("data-type");
                    this.hideLauncher();
                    if (type === "folder") this.launchApp("explorer", path);
                    else this.launchApp("explorer", VFS.getParentPath(path));
                };
            });
        };

        renderCommandPalette();

        if (searchInput) {
            searchInput.oninput = (e) => renderCommandPalette(e.target.value);
        }

        modal.onclick = (e) => {
            if (e.target === modal) this.hideLauncher();
        };
    }

    toggleLauncher() {
        const modal = document.getElementById("launcher-modal");
        const searchInput = document.getElementById("launcher-search");

        if (!modal) return;
        if (modal.classList.contains("active")) {
            this.hideLauncher();
        } else {
            modal.classList.add("active");
            if (searchInput) {
                searchInput.value = "";
                setTimeout(() => searchInput.focus(), 50);
            }
        }
    }

    hideLauncher() {
        const modal = document.getElementById("launcher-modal");
        if (modal) modal.classList.remove("active");
    }

    setupDesktopContextMenu() {
        const desktop = document.getElementById("nexus-desktop");
        let menu = document.getElementById("desktop-context-menu");

        if (!desktop) return;

        if (!menu) {
            menu = document.createElement("div");
            menu.id = "desktop-context-menu";
            menu.className = "nexus-context-menu";
            document.body.appendChild(menu);
        }

        desktop.addEventListener("contextmenu", (e) => {
            if (e.target.closest(".nexus-window") || e.target.closest(".dock-container") || e.target.closest(".launcher-modal")) return;
            e.preventDefault();

            menu.style.left = `${e.clientX}px`;
            menu.style.top = `${e.clientY}px`;
            menu.classList.add("active");

            menu.innerHTML = `
                <div class="ctx-item" id="ctx-new-folder">New Folder</div>
                <div class="ctx-item" id="ctx-new-file">New Text File</div>
                <div class="ctx-divider"></div>
                <div class="ctx-item" id="ctx-terminal">Open Terminal</div>
                <div class="ctx-item" id="ctx-files">Open Files</div>
                <div class="ctx-item" id="ctx-sysmon">Open System Monitor</div>
                <div class="ctx-divider"></div>
                <div class="ctx-item" id="ctx-settings">Personalize & Settings</div>
                <div class="ctx-item" id="ctx-refresh">Refresh Desktop</div>
            `;

            const dismiss = () => menu.classList.remove("active");
            document.addEventListener("click", dismiss, { once: true });

            menu.querySelector("#ctx-new-folder").onclick = async () => {
                dismiss();
                const name = prompt("New folder name:", "New Folder");
                if (name) {
                    try {
                        await VFS.createDirectory(`/NEXUS/${name}`);
                        notify(`Folder created: /NEXUS/${name}`, "success");
                    } catch (err) { notify(err.message, "error"); }
                }
            };

            menu.querySelector("#ctx-new-file").onclick = async () => {
                dismiss();
                const name = prompt("New text file name:", "notes.txt");
                if (name) {
                    try {
                        await VFS.createFile(`/NEXUS/${name}`, "");
                        notify(`File created: /NEXUS/${name}`, "success");
                    } catch (err) { notify(err.message, "error"); }
                }
            };

            menu.querySelector("#ctx-terminal").onclick = () => { dismiss(); this.launchApp("terminal"); };
            menu.querySelector("#ctx-files").onclick = () => { dismiss(); this.launchApp("explorer"); };
            menu.querySelector("#ctx-sysmon").onclick = () => { dismiss(); this.launchApp("sysmon"); };
            menu.querySelector("#ctx-settings").onclick = () => { dismiss(); this.launchApp("settings"); };
            menu.querySelector("#ctx-refresh").onclick = () => { dismiss(); notify("Desktop refreshed", "info"); };
        });
    }

    setupShortcutBus() {
        OSBus.on("shortcut:launcher", () => this.toggleLauncher());
        OSBus.on("shortcut:terminal", () => this.launchApp("terminal"));
        OSBus.on("shortcut:explorer", () => this.launchApp("explorer"));
        OSBus.on("app:relaunch", ({ appId }) => this.launchApp(appId));
        OSBus.on("shortcut:escape", () => {
            this.hideLauncher();
            const ctxMenu = document.getElementById("desktop-context-menu");
            if (ctxMenu) ctxMenu.classList.remove("active");
            const vfsCtxMenu = document.getElementById("vfs-context-menu");
            if (vfsCtxMenu) vfsCtxMenu.classList.remove("active");
        });
    }

    // App Launch with Error Boundary & Process Management
    launchApp(appId, ...args) {
        const app = this.apps.get(appId);
        if (!app || !app.launch) {
            console.error(`[Kernel] Application not found: ${appId}`);
            return null;
        }

        try {
            const appInstance = app.launch(...args);

            // Register in Process Manager
            const activeWin = Array.from(WM.windows.values()).find(w => w.appId === appId && !w.isMinimized);
            const winId = activeWin ? activeWin.id : null;
            ProcessManager.spawnProcess(appId, app.title, winId, Workspaces.activeWorkspaceId, appInstance);

            return appInstance;
        } catch (err) {
            console.error(`[Kernel] Runtime Error in App "${appId}":`, err);
            const win = Array.from(WM.windows.values()).find(w => w.appId === appId);
            if (win) {
                WM.showWindowErrorBoundary(win.id, err);
            } else {
                notify(`Application Launch Error: ${err.message}`, "error");
            }
            return null;
        }
    }
}

export const Kernel = new KernelEngine();
