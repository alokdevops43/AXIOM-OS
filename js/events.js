/**
 * NEXUS OS — Event Bus Engine
 * Lightweight, leak-proof publish/subscribe event dispatcher with once() and unsubscribe tracking.
 */

class EventBus {
    constructor() {
        this.listeners = new Map();
        this.eventCount = 0;
    }

    on(event, callback) {
        if (!this.listeners.has(event)) {
            this.listeners.set(event, []);
        }
        this.listeners.get(event).push(callback);
        
        // Return unsubscribe function
        return () => this.off(event, callback);
    }

    once(event, callback) {
        const remove = this.on(event, (...args) => {
            remove();
            callback(...args);
        });
        return remove;
    }

    off(event, callback) {
        if (!this.listeners.has(event)) return;
        const callbacks = this.listeners.get(event).filter(cb => cb !== callback);
        if (callbacks.length > 0) {
            this.listeners.set(event, callbacks);
        } else {
            this.listeners.delete(event);
        }
    }

    emit(event, payload) {
        this.eventCount++;
        if (!this.listeners.has(event)) return;
        const callbacks = [...this.listeners.get(event)];
        callbacks.forEach(cb => {
            try {
                cb(payload);
            } catch (err) {
                console.error(`[EventBus] Error in listener for "${event}":`, err);
            }
        });
    }

    getActiveListenerCount() {
        let total = 0;
        this.listeners.forEach(list => { total += list.length; });
        return total;
    }
}

export const OSBus = new EventBus();
