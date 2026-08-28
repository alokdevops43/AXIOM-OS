/**
 * NEXUS OS — Application Lifecycle Architecture
 * Provides a standardized base class for OS applications with phase tracking
 * and automatic memory/listener cleanup on destruction.
 */

export const AppState = {
    REGISTER: "REGISTER",
    INITIALIZE: "INITIALIZE",
    MOUNT: "MOUNT",
    RUNNING: "RUNNING",
    SUSPENDED: "SUSPENDED",
    CLOSED: "CLOSED",
    DESTROYED: "DESTROYED"
};

export class NexusApp {
    constructor(appId, title) {
        this.appId = appId;
        this.title = title;
        this.state = AppState.REGISTER;
        this.windowInstance = null;
        this.processId = null;

        // Resource Cleanup Trackers
        this.disposables = [];
        this.timers = new Set();
        this.animFrames = new Set();
    }

    // Lifecycle Hooks (Overridden by individual apps)
    async onInitialize() {}
    async onMount() {}
    async onPause() {}
    async onResume() {}
    async onDestroy() {}

    // Controlled Event Listener Registration
    addDisposableListener(target, event, handler, options) {
        target.addEventListener(event, handler, options);
        const dispose = () => {
            try {
                target.removeEventListener(event, handler, options);
            } catch {
                // Ignore failure if element already removed from DOM
            }
        };
        this.disposables.push(dispose);
        return dispose;
    }

    // Controlled Timer Registration
    addTimer(callback, delay, isInterval = false) {
        const id = isInterval 
            ? setInterval(callback, delay) 
            : setTimeout(() => {
                this.timers.delete(id);
                callback();
            }, delay);

        this.timers.add({ id, isInterval });
        return id;
    }

    clearTimer(id) {
        for (const t of this.timers) {
            if (t.id === id) {
                if (t.isInterval) clearInterval(id);
                else clearTimeout(id);
                this.timers.delete(t);
                break;
            }
        }
    }

    // Controlled Animation Frame Registration
    addAnimFrame(callback) {
        let frameId;
        const loop = (timestamp) => {
            this.animFrames.delete(frameId);
            callback(timestamp);
        };
        frameId = requestAnimationFrame(loop);
        this.animFrames.add(frameId);
        return frameId;
    }

    cancelAnimFrame(frameId) {
        cancelAnimationFrame(frameId);
        this.animFrames.delete(frameId);
    }

    // Complete Destruction & Cleanup Routine
    destroy() {
        if (this.state === AppState.DESTROYED) return;

        this.state = AppState.CLOSING;

        // 1. Call app custom destroy logic
        try {
            this.onDestroy();
        } catch (err) {
            console.error(`[AppLifecycle] Error during onDestroy for ${this.appId}:`, err);
        }

        // 2. Clean up all registered DOM listeners
        this.disposables.forEach(dispose => {
            try { dispose(); } catch {}
        });
        this.disposables = [];

        // 3. Clear all active timers & intervals
        this.timers.forEach(t => {
            if (t.isInterval) clearInterval(t.id);
            else clearTimeout(t.id);
        });
        this.timers.clear();

        // 4. Cancel all pending animation frames
        this.animFrames.forEach(fId => cancelAnimationFrame(fId));
        this.animFrames.clear();

        this.state = AppState.DESTROYED;
    }
}
