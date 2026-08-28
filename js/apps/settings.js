/**
 * NEXUS OS — System Settings Application
 * Controls theme selection, wallpaper customization, dock positioning,
 * session restoration, storage analytics, and factory reset.
 */

import { NexusApp } from "../app-lifecycle.js";
import { Theme } from "../theme.js";
import { Storage } from "../storage.js";
import { VFS } from "../filesystem.js";
import { WM } from "../window-manager.js";
import { ASSETS } from "../assets.js";
import { Session } from "../session.js";
import { FPSMonitor } from "../fps-monitor.js";
import { notify } from "../notifications.js";

export function launchSettings() {
    const existing = Array.from(WM.windows.values()).find(w => w.appId === "settings");
    if (existing) {
        WM.focusWindow(existing.id);
        return;
    }

    const app = new NexusApp("settings", "Settings");

    const win = WM.createWindow({
        appId: "settings",
        title: "NEXUS Control Panel",
        width: 780,
        height: 560,
        appInstance: app
    });

    app.windowInstance = win;

    win.bodyElement.innerHTML = `
        <div class="settings-app">
            <div class="settings-nav">
                <div class="set-nav-item active" data-section="appearance">Appearance</div>
                <div class="set-nav-item" data-section="interface">Interface</div>
                <div class="set-nav-item" data-section="session">Session & Dev</div>
                <div class="set-nav-item" data-section="system">System & Storage</div>
            </div>

            <div class="settings-content">
                <!-- Appearance Section -->
                <div class="settings-section active" id="sec-appearance-${win.id}">
                    <h3>Appearance & Themes</h3>
                    <div class="setting-group">
                        <label>Color Theme</label>
                        <div class="theme-options">
                            <button class="theme-card ${Theme.currentTheme === "dark" ? "active" : ""}" data-theme="dark">Dark Cyberpunk</button>
                            <button class="theme-card ${Theme.currentTheme === "light" ? "active" : ""}" data-theme="light">Minimal Light</button>
                            <button class="theme-card ${Theme.currentTheme === "minimal" ? "active" : ""}" data-theme="minimal">OLED Midnight</button>
                            <button class="theme-card ${Theme.currentTheme === "emerald" ? "active" : ""}" data-theme="emerald">Emerald Glow</button>
                        </div>
                    </div>

                    <div class="setting-group">
                        <label>Desktop Wallpaper</label>
                        <div class="wallpaper-options">
                            <div class="wp-card" data-wp="${ASSETS.wallpapers.default}">
                                <img src="${ASSETS.wallpapers.default}" alt="Default" />
                                <span>Default</span>
                            </div>
                            <div class="wp-card" data-wp="${ASSETS.wallpapers.cyberpunk}">
                                <img src="${ASSETS.wallpapers.cyberpunk}" alt="Cyberpunk" />
                                <span>Neon City</span>
                            </div>
                            <div class="wp-card" data-wp="${ASSETS.wallpapers.minimal}">
                                <img src="${ASSETS.wallpapers.minimal}" alt="Minimal" />
                                <span>Minimal</span>
                            </div>
                            <div class="wp-card" data-wp="${ASSETS.wallpapers.emerald}">
                                <img src="${ASSETS.wallpapers.emerald}" alt="Emerald" />
                                <span>Emerald</span>
                            </div>
                        </div>

                        <div class="custom-wp-input-wrap">
                            <input type="text" id="custom-wp-input-${win.id}" placeholder="Or paste direct image URL..." />
                            <button id="btn-apply-wp-${win.id}">Apply URL</button>
                        </div>
                    </div>
                </div>

                <!-- Interface Section -->
                <div class="settings-section" id="sec-interface-${win.id}">
                    <h3>Dock & Interface Options</h3>
                    <div class="setting-group">
                        <label>Dock Position</label>
                        <select id="dock-pos-select-${win.id}">
                            <option value="bottom" ${Theme.dockPosition === "bottom" ? "selected" : ""}>Bottom</option>
                            <option value="left" ${Theme.dockPosition === "left" ? "selected" : ""}>Left Side</option>
                            <option value="right" ${Theme.dockPosition === "right" ? "selected" : ""}>Right Side</option>
                        </select>
                    </div>

                    <div class="setting-group">
                        <label>Animation Intensity</label>
                        <select id="anim-select-${win.id}">
                            <option value="normal" ${Theme.animationIntensity === "normal" ? "selected" : ""}>Normal (Smooth 60fps)</option>
                            <option value="reduced" ${Theme.animationIntensity === "reduced" ? "selected" : ""}>Reduced Motion</option>
                        </select>
                    </div>
                </div>

                <!-- Session & Dev Section -->
                <div class="settings-section" id="sec-session-${win.id}">
                    <h3>Session & Developer Tools</h3>
                    <div class="setting-group">
                        <label>Session Restoration</label>
                        <div class="toggle-wrap">
                            <input type="checkbox" id="toggle-session-${win.id}" ${Session.enabled ? "checked" : ""} />
                            <span>Restore open windows & desktops upon page reload</span>
                        </div>
                    </div>

                    <div class="setting-group">
                        <label>Developer Performance Monitor</label>
                        <div class="toggle-wrap">
                            <input type="checkbox" id="toggle-fps-${win.id}" ${FPSMonitor.enabled ? "checked" : ""} />
                            <span>Enable Real-Time FPS HUD Overlay (Ctrl+Shift+D)</span>
                        </div>
                    </div>
                </div>

                <!-- System & Storage Section -->
                <div class="settings-section" id="sec-system-${win.id}">
                    <h3>System Health & Storage</h3>
                    <div class="setting-group">
                        <label>Virtual Storage Metrics</label>
                        <div class="storage-bar-wrap">
                            <div class="storage-bar-fill" id="storage-fill-${win.id}"></div>
                        </div>
                        <div class="storage-text" id="storage-text-${win.id}">Calculating storage...</div>
                    </div>

                    <div class="setting-group maintenance-group">
                        <label>System Maintenance</label>
                        <div class="maintenance-actions">
                            <button class="set-danger-btn" id="btn-reset-vfs-${win.id}">Reset Virtual Filesystem</button>
                            <button class="set-danger-btn" id="btn-factory-reset-${win.id}">Factory Reset NEXUS OS</button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;

    // Navigation switching
    win.bodyElement.querySelectorAll(".set-nav-item").forEach(item => {
        item.addEventListener("click", () => {
            win.bodyElement.querySelectorAll(".set-nav-item").forEach(i => i.classList.remove("active"));
            win.bodyElement.querySelectorAll(".settings-section").forEach(s => s.classList.remove("active"));

            item.classList.add("active");
            const targetSec = item.getAttribute("data-section");
            win.bodyElement.querySelector(`#sec-${targetSec}-${win.id}`).classList.add("active");
        });
    });

    // Theme switching
    win.bodyElement.querySelectorAll(".theme-card").forEach(btn => {
        btn.addEventListener("click", async () => {
            win.bodyElement.querySelectorAll(".theme-card").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            const theme = btn.getAttribute("data-theme");
            await Theme.setTheme(theme);
            notify(`Theme updated: ${theme}`, "info");
        });
    });

    // Wallpaper selection
    win.bodyElement.querySelectorAll(".wp-card").forEach(card => {
        card.addEventListener("click", async () => {
            const url = card.getAttribute("data-wp");
            await Theme.setWallpaper(url);
            notify("Wallpaper updated", "success");
        });
    });

    win.bodyElement.querySelector(`#btn-apply-wp-${win.id}`).onclick = async () => {
        const input = win.bodyElement.querySelector(`#custom-wp-input-${win.id}`);
        if (input.value.trim()) {
            await Theme.setWallpaper(input.value.trim());
            notify("Custom wallpaper applied", "success");
        }
    };

    // Dock position
    win.bodyElement.querySelector(`#dock-pos-select-${win.id}`).onchange = async (e) => {
        await Theme.setDockPosition(e.target.value);
        notify(`Dock position: ${e.target.value}`, "info");
    };

    // Animation intensity
    win.bodyElement.querySelector(`#anim-select-${win.id}`).onchange = async (e) => {
        await Theme.setAnimationIntensity(e.target.value);
        notify("Animation settings saved", "info");
    };

    // Session restoration toggle
    win.bodyElement.querySelector(`#toggle-session-${win.id}`).onchange = async (e) => {
        await Session.setSessionRestorationEnabled(e.target.checked);
        notify(`Session Restoration ${e.target.checked ? "Enabled" : "Disabled"}`, "info");
    };

    // FPS Monitor toggle
    win.bodyElement.querySelector(`#toggle-fps-${win.id}`).onchange = () => {
        FPSMonitor.toggle();
    };

    // Storage Usage Calculation
    const updateStorageMetrics = async () => {
        const metrics = await Storage.getStorageUsage();
        const fillEl = win.bodyElement.querySelector(`#storage-fill-${win.id}`);
        const textEl = win.bodyElement.querySelector(`#storage-text-${win.id}`);

        const usedMB = (metrics.usage / (1024 * 1024)).toFixed(2);
        const quotaMB = (metrics.quota / (1024 * 1024)).toFixed(2);
        const pct = metrics.quota > 0 ? ((metrics.usage / metrics.quota) * 100).toFixed(1) : 0;

        fillEl.style.width = `${Math.max(2, pct)}%`;
        textEl.textContent = `${usedMB} MB used of ${quotaMB > 0 ? quotaMB + " MB" : "Available Space"}`;
    };

    // Maintenance buttons
    win.bodyElement.querySelector(`#btn-reset-vfs-${win.id}`).onclick = async () => {
        if (confirm("Reset Virtual Filesystem? All custom files will be cleared and reset to default.")) {
            await VFS.resetFS();
            notify("Virtual Filesystem reset to defaults", "warning");
            updateStorageMetrics();
        }
    };

    win.bodyElement.querySelector(`#btn-factory-reset-${win.id}`).onclick = async () => {
        if (confirm("FACTORY RESET NEXUS OS? This will clear all settings, VFS files, sessions, and preferences.")) {
            await Storage.clearSettings();
            await Storage.clearFS();
            await VFS.seedDefaults();
            await Theme.setTheme("dark");
            await Theme.setWallpaper(ASSETS.wallpapers.default);
            notify("Factory Reset Complete. Reloading page...", "error", 3000);
            setTimeout(() => location.reload(), 1500);
        }
    };

    win.onClose = () => app.destroy();

    updateStorageMetrics();
}
