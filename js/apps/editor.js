/**
 * NEXUS OS — Code Editor Application
 * Multi-tab code editor with CodeMirror CDN integration, syntax highlighting,
 * VFS file tree integration, line numbers, and Ctrl+S direct VFS save.
 */

import { NexusApp } from "../app-lifecycle.js";
import { VFS } from "../filesystem.js";
import { WM } from "../window-manager.js";
import { OSBus } from "../events.js";
import { notify } from "../notifications.js";

export function launchEditor(initialFilePath = null) {
    const existing = Array.from(WM.windows.values()).find(w => w.appId === "editor");
    if (existing) {
        WM.focusWindow(existing.id);
        if (initialFilePath) existing.openFileTab(initialFilePath);
        return;
    }

    const app = new NexusApp("editor", "Code Editor");

    const win = WM.createWindow({
        appId: "editor",
        title: "NEXUS Code Editor",
        width: 880,
        height: 580,
        appInstance: app
    });

    app.windowInstance = win;

    let openTabs = [];
    let activeTabIdx = -1;
    let cmInstance = null;

    win.bodyElement.innerHTML = `
        <div class="editor-app">
            <div class="editor-header">
                <div class="editor-tabs" id="edit-tabs-${win.id}"></div>
                <div class="editor-toolbar-actions">
                    <button class="edit-btn btn-new" title="New File">New</button>
                    <button class="edit-btn btn-open" title="Open File">Open</button>
                    <button class="edit-btn btn-save" title="Save File (Ctrl+S)">Save</button>
                </div>
            </div>
            <div class="editor-main-layout">
                <div class="editor-sidebar" id="edit-sidebar-${win.id}">
                    <div class="sidebar-title">PROJECT FILES</div>
                    <div class="editor-tree" id="edit-tree-${win.id}"></div>
                </div>
                <div class="editor-code-container">
                    <textarea id="edit-textarea-${win.id}"></textarea>
                </div>
            </div>
            <div class="editor-statusbar">
                <span id="edit-status-file-${win.id}">No File Open</span>
                <span id="edit-status-pos-${win.id}">Ln 1, Col 1</span>
            </div>
        </div>
    `;

    const tabsEl = win.bodyElement.querySelector(`#edit-tabs-${win.id}`);
    const textareaEl = win.bodyElement.querySelector(`#edit-textarea-${win.id}`);
    const treeEl = win.bodyElement.querySelector(`#edit-tree-${win.id}`);
    const statusFileEl = win.bodyElement.querySelector(`#edit-status-file-${win.id}`);
    const statusPosEl = win.bodyElement.querySelector(`#edit-status-pos-${win.id}`);

    const newBtn = win.bodyElement.querySelector(".btn-new");
    const openBtn = win.bodyElement.querySelector(".btn-open");
    const saveBtn = win.bodyElement.querySelector(".btn-save");

    const initCodeMirror = () => {
        if (typeof CodeMirror !== "undefined") {
            cmInstance = CodeMirror.fromTextArea(textareaEl, {
                lineNumbers: true,
                theme: "material-darker",
                mode: "javascript",
                indentUnit: 4,
                tabSize: 4,
                lineWrapping: true
            });

            cmInstance.on("change", () => {
                if (activeTabIdx >= 0 && openTabs[activeTabIdx]) {
                    const activeTab = openTabs[activeTabIdx];
                    const currentVal = cmInstance.getValue();
                    if (currentVal !== activeTab.content) {
                        activeTab.content = currentVal;
                        activeTab.isDirty = true;
                        renderTabs();
                    }
                }
            });

            cmInstance.on("cursorActivity", () => {
                const pos = cmInstance.getCursor();
                statusPosEl.textContent = `Ln ${pos.line + 1}, Col ${pos.ch + 1}`;
            });
        }
    };

    const getModeByPath = (path) => {
        if (!path) return "javascript";
        const ext = path.split(".").pop().toLowerCase();
        if (ext === "html") return "htmlmixed";
        if (ext === "css") return "css";
        if (ext === "js") return "javascript";
        return "null";
    };

    const renderTabs = () => {
        tabsEl.innerHTML = openTabs.map((t, idx) => `
            <div class="editor-tab ${idx === activeTabIdx ? "active" : ""} ${t.isDirty ? "dirty" : ""}" data-idx="${idx}">
                <span class="tab-name">${t.name}${t.isDirty ? " *" : ""}</span>
                <span class="tab-close" data-idx="${idx}">&times;</span>
            </div>
        `).join("");

        tabsEl.querySelectorAll(".editor-tab").forEach(tabEl => {
            const idx = parseInt(tabEl.getAttribute("data-idx"));
            tabEl.onclick = (e) => {
                if (e.target.classList.contains("tab-close")) return;
                switchTab(idx);
            };
        });

        tabsEl.querySelectorAll(".tab-close").forEach(closeEl => {
            const idx = parseInt(closeEl.getAttribute("data-idx"));
            closeEl.onclick = (e) => { e.stopPropagation(); closeTab(idx); };
        });
    };

    const switchTab = (idx) => {
        if (idx < 0 || idx >= openTabs.length) return;
        activeTabIdx = idx;
        const tab = openTabs[idx];

        if (cmInstance) {
            cmInstance.setValue(tab.content);
            cmInstance.setOption("mode", getModeByPath(tab.path));
        } else {
            textareaEl.value = tab.content;
        }

        statusFileEl.textContent = tab.path || tab.name;
        renderTabs();
    };

    const openFileTab = async (filePath) => {
        const norm = VFS.normalizePath(filePath);
        const existingIdx = openTabs.findIndex(t => t.path === norm);
        if (existingIdx !== -1) { switchTab(existingIdx); return; }

        try {
            const content = await VFS.readFile(norm);
            const name = VFS.getBasename(norm);
            openTabs.push({ path: norm, name, content, isDirty: false });
            switchTab(openTabs.length - 1);
        } catch (err) { notify(`Failed to open file: ${err.message}`, "error"); }
    };

    win.openFileTab = openFileTab;

    const closeTab = (idx) => {
        const tab = openTabs[idx];
        if (tab && tab.isDirty) {
            if (!confirm(`Save changes to ${tab.name} before closing?`)) return;
        }
        openTabs.splice(idx, 1);
        if (activeTabIdx >= openTabs.length) activeTabIdx = openTabs.length - 1;
        if (activeTabIdx >= 0) switchTab(activeTabIdx);
        else {
            if (cmInstance) cmInstance.setValue("");
            statusFileEl.textContent = "No File Open";
            renderTabs();
        }
    };

    const saveActiveTab = async () => {
        if (activeTabIdx < 0 || !openTabs[activeTabIdx]) return;
        const tab = openTabs[activeTabIdx];

        if (!tab.path) {
            const pathInput = prompt("Enter target VFS file path:", "/NEXUS/Projects/untitled.js");
            if (!pathInput) return;
            tab.path = VFS.normalizePath(pathInput);
            tab.name = VFS.getBasename(tab.path);
        }

        try {
            await VFS.writeFile(tab.path, tab.content);
            tab.isDirty = false;
            renderTabs();
            notify(`Saved ${tab.name}`, "success");
        } catch (err) { notify(`Save error: ${err.message}`, "error"); }
    };

    const renderFileTree = async () => {
        try {
            const items = await VFS.searchNodes("", "/NEXUS");
            treeEl.innerHTML = items.map(item => `
                <div class="tree-item ${item.type}" data-path="${item.path}">
                    <span class="tree-icon">${item.type === "folder" ? "📁" : "📄"}</span>
                    <span class="tree-name">${item.name}</span>
                </div>
            `).join("");

            treeEl.querySelectorAll(".tree-item.file").forEach(el => {
                el.onclick = () => openFileTab(el.getAttribute("data-path"));
            });
        } catch {}
    };

    newBtn.onclick = () => {
        openTabs.push({ path: "", name: "untitled.js", content: "// New File\n", isDirty: true });
        switchTab(openTabs.length - 1);
    };

    openBtn.onclick = async () => {
        const filePath = prompt("Enter VFS file path to open:", "/NEXUS/Projects/index.html");
        if (filePath) await openFileTab(filePath);
    };

    saveBtn.onclick = () => saveActiveTab();

    const unsubShortcut = OSBus.on("shortcut:save", () => {
        if (WM.activeWindowId === win.id) saveActiveTab();
    });

    const unsubVFS = OSBus.on("vfs:changed", () => renderFileTree());

    win.onClose = () => {
        unsubShortcut();
        unsubVFS();
        app.destroy();
    };

    initCodeMirror();
    renderFileTree();

    if (initialFilePath) openFileTab(initialFilePath);
    else openFileTab("/NEXUS/Projects/index.html");
}
