/**
 * NEXUS OS — Process Manager Subsystem
 * Manages active processes, process IDs (PID), execution states, and workspace mappings.
 */

import { OSBus } from "./events.js";

export const ProcessState = {
    STARTING: "STARTING",
    RUNNING: "RUNNING",
    SUSPENDED: "SUSPENDED",
    CLOSING: "CLOSING",
    STOPPED: "STOPPED",
    CRASHED: "CRASHED"
};

class ProcessManagerEngine {
    constructor() {
        this.processes = new Map(); // pid -> processObj
        this.nextPid = 100;
    }

    spawnProcess(appId, title, windowId = null, workspaceId = "ws_1", appInstance = null) {
        const pid = this.nextPid++;
        const process = {
            pid,
            appId,
            title,
            windowId,
            workspaceId,
            state: ProcessState.STARTING,
            createdTimestamp: Date.now(),
            appInstance
        };

        this.processes.set(pid, process);
        process.state = ProcessState.RUNNING;

        if (appInstance) {
            appInstance.processId = pid;
        }

        OSBus.emit("process:spawned", { process });
        return process;
    }

    updateState(pid, newState) {
        const proc = this.processes.get(pid);
        if (!proc) return;
        proc.state = newState;
        OSBus.emit("process:updated", { process: proc });
    }

    terminateProcess(pid) {
        const proc = this.processes.get(pid);
        if (!proc) return;

        proc.state = ProcessState.CLOSING;

        if (proc.appInstance && typeof proc.appInstance.destroy === "function") {
            try {
                proc.appInstance.destroy();
            } catch (err) {
                console.error(`[ProcessManager] Error terminating app instance for PID ${pid}:`, err);
            }
        }

        proc.state = ProcessState.STOPPED;
        this.processes.delete(pid);
        OSBus.emit("process:terminated", { pid, process: proc });
    }

    terminateByWindow(windowId) {
        for (const [pid, proc] of this.processes.entries()) {
            if (proc.windowId === windowId) {
                this.terminateProcess(pid);
                break;
            }
        }
    }

    getProcesses() {
        return Array.from(this.processes.values());
    }

    getProcessByWindow(windowId) {
        for (const proc of this.processes.values()) {
            if (proc.windowId === windowId) return proc;
        }
        return null;
    }
}

export const ProcessManager = new ProcessManagerEngine();
