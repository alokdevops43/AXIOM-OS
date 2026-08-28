/**
 * NEXUS OS — System Monitor Application
 * Displays genuine runtime browser statistics: Process table, window tree, VFS storage,
 * event bus metrics, and live process termination control.
 */

import { NexusApp } from "../app-lifecycle.js";
import { ProcessManager } from "../process-manager.js";
import { WM } from "../window-manager.js";
import { Storage } from "../storage.js";
import { OSBus } from "../events.js";
import { notify } from "../notifications.js";

export function launchSystemMonitor() {
    const existing = Array.from(WM.windows.values()).find(w => w.appId === "sysmon");
    if (existing) {
        WM.focusWindow(existing.id);
        return;
    }

    const app = new NexusApp("sysmon", "System Monitor");

    const win = WM.createWindow({
        appId: "sysmon",
        title: "NEXUS System Monitor",
        width: 820,
        height: 540,
        appInstance: app
    });

    app.windowInstance = win;

    win.bodyElement.innerHTML = `
        <div class="sysmon-app">
            <div class="sysmon-header">
                <div class="sysmon-nav">
                    <button class="sysmon-nav-btn active" data-tab="processes">Processes</button>
                    <button class="sysmon-nav-btn" data-tab="windows">Windows</button>
                    <button class="sysmon-nav-btn" data-tab="storage">Storage Breakdown</button>
                    <button class="sysmon-nav-btn" data-tab="events">Event Activity</button>
                </div>
                <div class="sysmon-refresh-indicator" id="sysmon-ref-${win.id}">Live Metric Stream</div>
            </div>

            <div class="sysmon-content">
                <!-- Processes Tab -->
                <div class="sysmon-tab active" id="tab-processes-${win.id}">
                    <table class="sysmon-table">
                        <thead>
                            <tr>
                                <th>PID</th>
                                <th>Process Title</th>
                                <th>App ID</th>
                                <th>State</th>
                                <th>Workspace</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody id="sysmon-proc-list-${win.id}"></tbody>
                    </table>
                </div>

                <!-- Windows Tab -->
                <div class="sysmon-tab" id="tab-windows-${win.id}">
                    <table class="sysmon-table">
                        <thead>
                            <tr>
                                <th>Window ID</th>
                                <th>App ID</th>
                                <th>Title</th>
                                <th>Bounds</th>
                                <th>Z-Index</th>
                                <th>State</th>
                            </tr>
                        </thead>
                        <tbody id="sysmon-win-list-${win.id}"></tbody>
                    </table>
                </div>

                <!-- Storage Tab -->
                <div class="sysmon-tab" id="tab-storage-${win.id}">
                    <div class="sysmon-card-grid">
                        <div class="sysmon-card">
                            <div class="card-label">IndexedDB Usage</div>
                            <div class="card-value" id="sysmon-store-used-${win.id}">0 MB</div>
                        </div>
                        <div class="sysmon-card">
                            <div class="card-label">Quota Limit</div>
                            <div class="card-value" id="sysmon-store-quota-${win.id}">0 MB</div>
                        </div>
                        <div class="sysmon-card">
                            <div class="card-label">Total VFS Nodes</div>
                            <div class="card-value" id="sysmon-store-nodes-${win.id}">0</div>
                        </div>
                    </div>
                </div>

                <!-- Events Tab -->
                <div class="sysmon-tab" id="tab-events-${win.id}">
                    <div class="sysmon-card-grid">
                        <div class="sysmon-card">
                            <div class="card-label">Total Events Emitted</div>
                            <div class="card-value" id="sysmon-evt-count-${win.id}">0</div>
                        </div>
                        <div class="sysmon-card">
                            <div class="card-label">Active Subscriptions</div>
                            <div class="card-value" id="sysmon-evt-subs-${win.id}">0</div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;

    const procListEl = win.bodyElement.querySelector(`#sysmon-proc-list-${win.id}`);
    const winListEl = win.bodyElement.querySelector(`#sysmon-win-list-${win.id}`);
    const storeUsedEl = win.bodyElement.querySelector(`#sysmon-store-used-${win.id}`);
    const storeQuotaEl = win.bodyElement.querySelector(`#sysmon-store-quota-${win.id}`);
    const storeNodesEl = win.bodyElement.querySelector(`#sysmon-store-nodes-${win.id}`);
    const evtCountEl = win.bodyElement.querySelector(`#sysmon-evt-count-${win.id}`);
    const evtSubsEl = win.bodyElement.querySelector(`#sysmon-evt-subs-${win.id}`);

    // Tab Navigation
    win.bodyElement.querySelectorAll(".sysmon-nav-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            win.bodyElement.querySelectorAll(".sysmon-nav-btn").forEach(b => b.classList.remove("active"));
            win.bodyElement.querySelectorAll(".sysmon-tab").forEach(t => t.classList.remove("active"));

            btn.classList.add("active");
            const targetTab = btn.getAttribute("data-tab");
            win.bodyElement.querySelector(`#tab-${targetTab}-${win.id}`).classList.add("active");
        });
    });

    const updateMetrics = async () => {
        // 1. Processes Table
        const procs = ProcessManager.getProcesses();
        procListEl.innerHTML = procs.map(p => `
            <tr>
                <td class="mon-mono">${p.pid}</td>
                <td><strong>${p.title}</strong></td>
                <td class="mon-mono">${p.appId}</td>
                <td><span class="mon-badge badge-${p.state.toLowerCase()}">${p.state}</span></td>
                <td class="mon-mono">${p.workspaceId}</td>
                <td><button class="mon-btn btn-kill" data-pid="${p.pid}">Kill</button></td>
            </tr>
        `).join("");

        procListEl.querySelectorAll(".btn-kill").forEach(btn => {
            btn.onclick = () => {
                const pid = parseInt(btn.getAttribute("data-pid"));
                ProcessManager.terminateProcess(pid);
                notify(`Process PID ${pid} terminated`, "warning");
                updateMetrics();
            };
        });

        // 2. Windows Table
        const wins = Array.from(WM.windows.values());
        winListEl.innerHTML = wins.map(w => `
            <tr>
                <td class="mon-mono">${w.id}</td>
                <td>${w.appId}</td>
                <td>${w.title}</td>
                <td class="mon-mono">${w.width}x${w.height} @ (${w.x},${w.y})</td>
                <td class="mon-mono">${w.element.style.zIndex}</td>
                <td>${w.isMaximized ? "Maximized" : w.isMinimized ? "Minimized" : "Normal"}</td>
            </tr>
        `).join("");

        // 3. Storage Metrics
        const storageMetrics = await Storage.getStorageUsage();
        const allNodes = await Storage.getAllFSNodes();
        storeUsedEl.textContent = `${(storageMetrics.usage / (1024 * 1024)).toFixed(2)} MB`;
        storeQuotaEl.textContent = storageMetrics.quota > 0 ? `${(storageMetrics.quota / (1024 * 1024)).toFixed(2)} MB` : "Unrestricted";
        storeNodesEl.textContent = allNodes.length;

        // 4. Event Bus Metrics
        evtCountEl.textContent = OSBus.eventCount;
        evtSubsEl.textContent = OSBus.getActiveListenerCount();
    };

    // App Lifecycle Registration
    app.addTimer(() => {
        updateMetrics();
    }, 1000, true);

    win.onClose = () => {
        app.destroy();
    };

    updateMetrics();
}
