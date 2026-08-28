/**
 * NEXUS OS — Toast Notification Engine
 * Manages toast notifications with sound cues, icons, and auto-dismiss.
 */

import { OSBus } from "./events.js";

class NotificationEngine {
    constructor() {
        this.container = null;
        this.audioCtx = null;
    }

    init() {
        this.container = document.getElementById("toast-container");
        if (!this.container) {
            this.container = document.createElement("div");
            this.container.id = "toast-container";
            this.container.className = "toast-container";
            document.body.appendChild(this.container);
        }

        OSBus.on("toast:notify", ({ message, type, duration }) => {
            this.show(message, type, duration);
        });
    }

    // Audio cue generator using Web Audio API
    playAudioCue(type) {
        try {
            if (!this.audioCtx) {
                this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            }
            if (this.audioCtx.state === "suspended") {
                this.audioCtx.resume();
            }

            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();

            osc.type = "sine";
            const freqMap = {
                info: 523.25,     // C5
                success: 659.25,  // E5
                warning: 440,     // A4
                error: 349.23     // F4
            };

            osc.frequency.setValueAtTime(freqMap[type] || 440, this.audioCtx.currentTime);
            gain.gain.setValueAtTime(0.05, this.audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.15);

            osc.connect(gain);
            gain.connect(this.audioCtx.destination);

            osc.start();
            osc.stop(this.audioCtx.currentTime + 0.15);
        } catch {
            // Audio context failure ignored (e.g., prior to user gesture)
        }
    }

    show(message, type = "info", duration = 3000) {
        if (!this.container) this.init();

        const toast = document.createElement("div");
        toast.className = `toast toast-${type}`;

        const iconMap = {
            info: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`,
            success: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`,
            warning: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>`,
            error: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`
        };

        toast.innerHTML = `
            <div class="toast-icon">${iconMap[type] || iconMap.info}</div>
            <div class="toast-message">${message}</div>
            <button class="toast-close" aria-label="Close">&times;</button>
        `;

        this.container.appendChild(toast);
        this.playAudioCue(type);

        const closeBtn = toast.querySelector(".toast-close");
        const dismiss = () => {
            toast.classList.add("toast-hiding");
            setTimeout(() => {
                if (toast.parentNode) toast.parentNode.removeChild(toast);
            }, 250);
        };

        closeBtn.addEventListener("click", dismiss);

        if (duration > 0) {
            setTimeout(dismiss, duration);
        }
    }
}

export const Notifications = new NotificationEngine();

export function notify(message, type = "info", duration = 3000) {
    OSBus.emit("toast:notify", { message, type, duration });
}
