/**
 * NEXUS OS — Theme & Appearance Controller
 * Manages OS themes, accent colors, wallpapers, dock positions, and persistence.
 */

import { Storage } from "./storage.js";
import { ASSETS } from "./assets.js";
import { OSBus } from "./events.js";

class ThemeController {
    constructor() {
        this.currentTheme = "dark";
        this.currentWallpaper = ASSETS.wallpapers.default;
        this.dockPosition = "bottom";
        this.animationIntensity = "normal";
    }

    async init() {
        this.currentTheme = await Storage.getSetting("theme", "dark");
        this.currentWallpaper = await Storage.getSetting("wallpaper", ASSETS.wallpapers.default);
        this.dockPosition = await Storage.getSetting("dockPosition", "bottom");
        this.animationIntensity = await Storage.getSetting("animationIntensity", "normal");

        this.applyTheme();
    }

    async setTheme(themeName) {
        this.currentTheme = themeName;
        await Storage.saveSetting("theme", themeName);
        this.applyTheme();
        OSBus.emit("theme:changed", { theme: themeName });
    }

    async setWallpaper(url) {
        this.currentWallpaper = url;
        await Storage.saveSetting("wallpaper", url);
        this.applyTheme();
        OSBus.emit("wallpaper:changed", { wallpaper: url });
    }

    async setDockPosition(pos) {
        this.dockPosition = pos;
        await Storage.saveSetting("dockPosition", pos);
        this.applyTheme();
        OSBus.emit("dock:changed", { position: pos });
    }

    async setAnimationIntensity(intensity) {
        this.animationIntensity = intensity;
        await Storage.saveSetting("animationIntensity", intensity);
        this.applyTheme();
    }

    applyTheme() {
        const root = document.documentElement;
        root.setAttribute("data-theme", this.currentTheme);
        root.setAttribute("data-dock-pos", this.dockPosition);
        root.setAttribute("data-anim", this.animationIntensity);

        const desktopEl = document.getElementById("nexus-desktop");
        if (desktopEl) {
            desktopEl.style.backgroundImage = `url("${this.currentWallpaper}")`;
        }
    }
}

export const Theme = new ThemeController();
