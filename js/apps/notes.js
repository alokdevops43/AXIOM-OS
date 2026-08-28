/**
 * NEXUS OS — Text Notes Application
 * Clean plain-text editor with word/char counters, autosave, and VFS file loading.
 */

import { NexusApp } from "../app-lifecycle.js";
import { VFS } from "../filesystem.js";
import { WM } from "../window-manager.js";
import { notify } from "../notifications.js";

export function launchNotes(initialFilePath = "/NEXUS/Documents/welcome.txt") {
    const existing = Array.from(WM.windows.values()).find(w => w.appId === "notes");
    if (existing) {
        WM.focusWindow(existing.id);
        if (initialFilePath) existing.loadNote(initialFilePath);
        return;
    }

    const app = new NexusApp("notes", "Notes");

    const win = WM.createWindow({
        appId: "notes",
        title: "NEXUS Notes",
        width: 680,
        height: 480,
        appInstance: app
    });

    app.windowInstance = win;

    let currentPath = VFS.normalizePath(initialFilePath);

    win.bodyElement.innerHTML = `
        <div class="notes-app">
            <div class="notes-toolbar">
                <div class="notes-title-input-wrap">
                    <input type="text" class="notes-filepath-input" id="notes-path-${win.id}" value="${currentPath}" />
                </div>
                <div class="notes-actions">
                    <button class="notes-btn btn-new">New</button>
                    <button class="notes-btn btn-open">Open</button>
                    <button class="notes-btn btn-save">Save</button>
                </div>
            </div>
            <textarea class="notes-textarea" id="notes-text-${win.id}" placeholder="Type your notes here..."></textarea>
            <div class="notes-statusbar">
                <span id="notes-counts-${win.id}">0 Words | 0 Characters</span>
                <span id="notes-saved-status-${win.id}">Saved</span>
            </div>
        </div>
    `;

    const pathInput = win.bodyElement.querySelector(`#notes-path-${win.id}`);
    const textarea = win.bodyElement.querySelector(`#notes-text-${win.id}`);
    const countsEl = win.bodyElement.querySelector(`#notes-counts-${win.id}`);
    const statusEl = win.bodyElement.querySelector(`#notes-saved-status-${win.id}`);

    const newBtn = win.bodyElement.querySelector(".btn-new");
    const openBtn = win.bodyElement.querySelector(".btn-open");
    const saveBtn = win.bodyElement.querySelector(".btn-save");

    const updateMetrics = () => {
        const text = textarea.value;
        const chars = text.length;
        const words = text.trim() ? text.trim().split(/\s+/).length : 0;
        countsEl.textContent = `${words} Words | ${chars} Characters`;
    };

    const loadNote = async (filePath) => {
        try {
            const norm = VFS.normalizePath(filePath);
            const content = await VFS.readFile(norm);
            currentPath = norm;
            pathInput.value = currentPath;
            textarea.value = content;
            updateMetrics();
            statusEl.textContent = "Loaded";
        } catch (err) { notify(`Note load error: ${err.message}`, "error"); }
    };

    win.loadNote = loadNote;

    const saveNote = async () => {
        try {
            currentPath = VFS.normalizePath(pathInput.value);
            await VFS.writeFile(currentPath, textarea.value);
            statusEl.textContent = "Saved";
            notify(`Note saved: ${VFS.getBasename(currentPath)}`, "success");
        } catch (err) {
            notify(`Note save error: ${err.message}`, "error");
            statusEl.textContent = "Save Failed";
        }
    };

    app.addDisposableListener(textarea, "input", () => {
        updateMetrics();
        statusEl.textContent = "Unsaved changes...";
        app.clearTimer("autosave");
        app.addTimer(() => saveNote(), 2000);
    });

    newBtn.onclick = () => {
        currentPath = "/NEXUS/Documents/new_note.txt";
        pathInput.value = currentPath;
        textarea.value = "";
        updateMetrics();
        statusEl.textContent = "New Note";
    };

    openBtn.onclick = async () => {
        const filePath = prompt("Enter VFS note path to open:", "/NEXUS/Documents/welcome.txt");
        if (filePath) await loadNote(filePath);
    };

    saveBtn.onclick = () => saveNote();

    win.onClose = () => app.destroy();

    loadNote(currentPath);
}
