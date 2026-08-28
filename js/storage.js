/**
 * NEXUS OS — Low-Level Storage Engine (IndexedDB)
 * Manages IndexedDB persistence for Virtual Filesystem and OS Settings Store.
 */

const DB_NAME = "NexusOS_DB";
const DB_VERSION = 1;

class StorageEngine {
    constructor() {
        this.db = null;
    }

    async init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, DB_VERSION);

            request.onupgradeneeded = (e) => {
                const db = e.target.result;

                // Virtual Filesystem Store
                if (!db.objectStoreNames.contains("filesystem")) {
                    const fsStore = db.createObjectStore("filesystem", { keyPath: "path" });
                    fsStore.createIndex("parent", "parent", { unique: false });
                    fsStore.createIndex("type", "type", { unique: false });
                }

                // OS Settings Store
                if (!db.objectStoreNames.contains("settings")) {
                    db.createObjectStore("settings", { keyPath: "key" });
                }
            };

            request.onsuccess = (e) => {
                this.db = e.target.result;
                resolve(this);
            };

            request.onerror = (e) => {
                console.error("[StorageEngine] Failed to open IndexedDB:", e.target.error);
                reject(e.target.error);
            };
        });
    }

    // Generic Transaction Helper
    _tx(storeName, mode, callback) {
        return new Promise((resolve, reject) => {
            if (!this.db) return reject(new Error("Storage Engine not initialized."));
            const tx = this.db.transaction(storeName, mode);
            const store = tx.objectStore(storeName);
            const request = callback(store);

            tx.oncomplete = () => resolve(request ? request.result : undefined);
            tx.onerror = (e) => reject(e.target.error);
        });
    }

    // --- Filesystem CRUD ---

    async getFSNode(path) {
        return this._tx("filesystem", "readonly", store => store.get(path));
    }

    async getFSChildren(parentPath) {
        return new Promise((resolve, reject) => {
            if (!this.db) return reject(new Error("Storage Engine not initialized."));
            const tx = this.db.transaction("filesystem", "readonly");
            const store = tx.objectStore("filesystem");
            const index = store.index("parent");
            const request = index.getAll(parentPath);

            request.onsuccess = () => resolve(request.result || []);
            request.onerror = (e) => reject(e.target.error);
        });
    }

    async getAllFSNodes() {
        return this._tx("filesystem", "readonly", store => store.getAll());
    }

    async saveFSNode(node) {
        return this._tx("filesystem", "readwrite", store => store.put(node));
    }

    async deleteFSNode(path) {
        return this._tx("filesystem", "readwrite", store => store.delete(path));
    }

    async clearFS() {
        return this._tx("filesystem", "readwrite", store => store.clear());
    }

    // --- Settings CRUD ---

    async getSetting(key, defaultValue = null) {
        try {
            const res = await this._tx("settings", "readonly", store => store.get(key));
            return res ? res.value : defaultValue;
        } catch {
            return defaultValue;
        }
    }

    async saveSetting(key, value) {
        return this._tx("settings", "readwrite", store => store.put({ key, value }));
    }

    async clearSettings() {
        return this._tx("settings", "readwrite", store => store.clear());
    }

    // --- Storage Metrics ---
    async getStorageUsage() {
        if (navigator.storage && navigator.storage.estimate) {
            const estimate = await navigator.storage.estimate();
            return {
                usage: estimate.usage || 0,
                quota: estimate.quota || 0
            };
        }
        return { usage: 0, quota: 0 };
    }
}

export const Storage = new StorageEngine();
