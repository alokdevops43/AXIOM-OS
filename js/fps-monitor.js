/**
 * NEXUS OS — Real-Time FPS & Runtime Metrics Monitor
 * Measures actual frame timing delta, DOM node count, process count, and active windows.
 */

import { ProcessManager } from "./process-manager.js";
import { WM } from "./window-manager.js";
import { OSBus } from "./events.js";

class FPSMonitorEngine {
    constructor() {
        this.enabled = false;
        this.container = null;
        this.fps = 60;
        this.frameTime = 16.6;
        this.lastTime = performance.now();
        this.frameCount = 0;
        this.animFrameId = null;
    }

    init() {
        this.container = document.getElementById("fps-hud");
        if (!this.container) {
            this.container = document.createElement("div");
            this.container.id = "fps-hud";
            this.container.className = "fps-hud";
            document.body.appendChild(this.container);
        }
    }

    toggle() {
        this.enabled = !this.enabled;
        if (this.enabled) {
            this.container.classList.add("active");
            this.startLoop();
        } else {
            this.container.classList.remove("active");
            this.stopLoop();
        }
    }

    startLoop() {
        this.lastTime = performance.now();
        this.frameCount = 0;

        const loop = (now) => {
            const delta = now - this.lastTime;
            this.frameCount++;

            if (delta >= 500) { // Update metrics every 500ms
                this.fps = Math.round((this.frameCount * 1000) / delta);
                this.frameTime = (delta / this.frameCount).toFixed(1);
                this.frameCount = 0;
                this.lastTime = now;
                this.renderHUD();
            }

            if (this.enabled) {
                this.animFrameId = requestAnimationFrame(loop);
            }
        };

        this.animFrameId = requestAnimationFrame(loop);
    }

    stopLoop() {
        if (this.animFrameId) {
            cancelAnimationFrame(this.animFrameId);
            this.animFrameId = null;
        }
    }

    renderHUD() {
        if (!this.container) this.init();

        const processCount = ProcessManager.getProcesses().length;
        const windowCount = WM.windows.size;
        const domCount = document.getElementsByTagName("*").length;
        const listenersCount = OSBus.getActiveListenerCount();

        this.container.innerHTML = `
            <div class="fps-hud-row"><span class="hud-label">FPS:</span> <span class="hud-val ${this.fps < 45 ? "warn" : ""}">${this.fps}</span></div>
            <div class="fps-hud-row"><span class="hud-label">Frame Time:</span> <span class="hud-val">${this.frameTime} ms</span></div>
            <div class="fps-hud-row"><span class="hud-label">Processes:</span> <span class="hud-val">${processCount}</span></div>
            <div class="fps-hud-row"><span class="hud-label">Windows:</span> <span class="hud-val">${windowCount}</span></div>
            <div class="fps-hud-row"><span class="hud-label">DOM Nodes:</span> <span class="hud-val">${domCount}</span></div>
            <div class="fps-hud-row"><span class="hud-label">Event Listeners:</span> <span class="hud-val">${listenersCount}</span></div>
        `;
    }
}

export const FPSMonitor = new FPSMonitorEngine();
