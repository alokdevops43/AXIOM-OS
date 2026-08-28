/**
 * NEXUS OS — File Explorer Application (Advanced Upgrade)
 * Features dual panel file browser, HTML5 Drag & Drop file movement, Preview Panel,
 * File Metadata inspector, context menu, breadcrumbs, and VFS transaction safety.
 */

import { NexusApp } from "../app-lifecycle.js";
import { VFS } from "../filesystem.js";
import { WM } from "../window-manager.js";
import { ASSETS } from "../assets.js";
import { OSBus } from "../events.js";
import { notify } from "../notifications.js";
import { VFSHistory } from "../vfs-history.js";

// Application Launchers
import { launchEditor } from "./editor.js";
import { launchNotes } from "./notes.js";
import { launchGallery } from "./gallery.js";
import { launchMusic } from "./music.js";
import { launchVideo } from "./video.js";

export function launchExplorer(initialPath = "/NEXUS") {
    const existing = Array.from(WM.windows.values()).find(w => w.appId === "explorer");
    if (existing) {
        WM.focusWindow(existing.id);
        return;
    }

    const app = new NexusApp("explorer", "Files");

    const win = WM.createWindow({
        appId: "explorer",
        title: "NEXUS Files",
        width: 960,
        height: 580,
        appInstance: app
    });

    app.windowInstance = win;

    let currentDir = VFS.normalizePath(initialPath);
    let viewMode = "grid";
    let history = [currentDir];
    let historyIdx = 0;
    let clipboard = null;
    let selectedNode = null;

    win.bodyElement.innerHTML = `
        <div class="explorer-app">
            <div class="explorer-toolbar">
                <div class="explorer-nav-buttons">
                    <button class="exp-btn btn-back" title="Back">&larr;</button>
                    <button class="exp-btn btn-forward" title="Forward">&rarr;</button>
                    <button class="exp-btn btn-up" title="Up one level">&uarr;</button>
                </div>
                <div class="explorer-breadcrumbs" id="exp-breadcrumbs-${win.id}"></div>
                <div class="explorer-toolbar-actions">
                    <input type="text" class="explorer-search" id="exp-search-${win.id}" placeholder="Search files..." />
                    <button class="exp-btn btn-new-folder" title="New Folder">+ Folder</button>
                    <button class="exp-btn btn-new-file" title="New File">+ File</button>
                    <button class="exp-btn btn-toggle-view" title="Toggle View">Grid/List</button>
                </div>
            </div>

            <div class="explorer-body">
                <div class="explorer-sidebar">
                    <div class="sidebar-section-title">QUICK ACCESS</div>
                    <div class="sidebar-item" data-path="/NEXUS">${ASSETS.icons.folder} <span>NEXUS Root</span></div>
                    <div class="sidebar-item" data-path="/NEXUS/Documents">${ASSETS.icons.folder} <span>Documents</span></div>
                    <div class="sidebar-item" data-path="/NEXUS/Pictures">${ASSETS.icons.folder} <span>Pictures</span></div>
                    <div class="sidebar-item" data-path="/NEXUS/Music">${ASSETS.icons.folder} <span>Music</span></div>
                    <div class="sidebar-item" data-path="/NEXUS/Projects">${ASSETS.icons.folder} <span>Projects</span></div>
                </div>

                <div class="explorer-main">
                    <div class="explorer-items-container view-grid" id="exp-items-${win.id}"></div>
                </div>

                <!-- Right Side File Preview & Metadata Panel -->
                <div class="explorer-preview-panel" id="exp-preview-${win.id}">
                    <div class="preview-empty">Select a file to preview</div>
                </div>
            </div>
            <div class="explorer-statusbar" id="exp-status-${win.id}">0 items</div>
        </div>
    `;

    const breadcrumbsEl = win.bodyElement.querySelector(`#exp-breadcrumbs-${win.id}`);
    const itemsEl = win.bodyElement.querySelector(`#exp-items-${win.id}`);
    const previewEl = win.bodyElement.querySelector(`#exp-preview-${win.id}`);
    const statusEl = win.bodyElement.querySelector(`#exp-status-${win.id}`);
    const searchInput = win.bodyElement.querySelector(`#exp-search-${win.id}`);

    const backBtn = win.bodyElement.querySelector(".btn-back");
    const fwdBtn = win.bodyElement.querySelector(".btn-forward");
    const upBtn = win.bodyElement.querySelector(".btn-up");
    const newFolderBtn = win.bodyElement.querySelector(".btn-new-folder");
    const newFileBtn = win.bodyElement.querySelector(".btn-new-file");
    const viewToggleBtn = win.bodyElement.querySelector(".btn-toggle-view");

    // Sidebar Click Handlers
    win.bodyElement.querySelectorAll(".sidebar-item").forEach(item => {
        app.addDisposableListener(item, "click", () => {
            navigateTo(item.getAttribute("data-path"));
        });
    });

    const navigateTo = async (path, pushHistory = true) => {
        try {
            const norm = VFS.normalizePath(path);
            const node = await VFS.getNode(norm);
            if (!node || node.type !== "folder") return;

            currentDir = norm;
            selectedNode = null;
            renderPreviewPanel(null);

            if (pushHistory) {
                history = history.slice(0, historyIdx + 1);
                history.push(currentDir);
                historyIdx = history.length - 1;
            }
            updateNavState();
            await renderContent();
        } catch (err) {
            notify(err.message, "error");
        }
    };

    const updateNavState = () => {
        backBtn.disabled = historyIdx <= 0;
        fwdBtn.disabled = historyIdx >= history.length - 1;
        upBtn.disabled = currentDir === "/NEXUS";

        const parts = currentDir.split("/").filter(Boolean);
        let accumulated = "";
        breadcrumbsEl.innerHTML = parts.map(part => {
            accumulated += "/" + part;
            const currentAcc = accumulated;
            return `<span class="breadcrumb-crumb" data-path="${currentAcc}">${part}</span>`;
        }).join(` <span class="breadcrumb-sep">&rsaquo;</span> `);

        breadcrumbsEl.querySelectorAll(".breadcrumb-crumb").forEach(crumb => {
            const crumbPath = crumb.getAttribute("data-path");
            crumb.addEventListener("click", () => navigateTo(crumbPath));

            // Drop target on breadcrumbs
            crumb.addEventListener("dragover", (e) => {
                e.preventDefault();
                crumb.classList.add("drag-over");
            });
            crumb.addEventListener("dragleave", () => crumb.classList.remove("drag-over"));
            crumb.addEventListener("drop", async (e) => {
                e.preventDefault();
                crumb.classList.remove("drag-over");
                const sourcePath = e.dataTransfer.getData("text/plain");
                if (sourcePath) {
                    try {
                        await VFS.moveNode(sourcePath, crumbPath);
                        notify(`Moved ${VFS.getBasename(sourcePath)} to ${crumbPath}`, "success");
                    } catch (err) {
                        notify(err.message, "error");
                    }
                }
            });
        });
    };

    const getItemIcon = (node) => {
        if (node.type === "folder") return ASSETS.icons.folder;
        const ext = node.name.split(".").pop().toLowerCase();
        if (["html", "css", "js", "json"].includes(ext)) return ASSETS.icons.fileCode;
        if (["jpg", "jpeg", "png", "webp", "gif"].includes(ext)) return ASSETS.icons.fileImage;
        if (["mp3", "wav", "ogg"].includes(ext)) return ASSETS.icons.fileAudio;
        if (["mp4", "webm"].includes(ext)) return ASSETS.icons.fileVideo;
        return ASSETS.icons.fileText;
    };

    const renderContent = async (filterQuery = "") => {
        try {
            let items = await VFS.readDirectory(currentDir);
            if (filterQuery) {
                items = items.filter(item => item.name.toLowerCase().includes(filterQuery.toLowerCase()));
            }

            statusEl.textContent = `${items.length} item${items.length === 1 ? "" : "s"}`;
            itemsEl.className = `explorer-items-container view-${viewMode}`;

            if (items.length === 0) {
                itemsEl.innerHTML = `<div class="explorer-empty">This folder is empty</div>`;
                return;
            }

            itemsEl.innerHTML = items.map(item => `
                <div class="explorer-item" data-path="${item.path}" data-type="${item.type}" draggable="true">
                    <div class="item-icon">${getItemIcon(item)}</div>
                    <div class="item-name">${item.name}</div>
                    <div class="item-meta">${item.type === "folder" ? "Folder" : formatSize(item.size)}</div>
                </div>
            `).join("");

            // Item Drag & Drop + Click Listeners
            itemsEl.querySelectorAll(".explorer-item").forEach(el => {
                const path = el.getAttribute("data-path");
                const type = el.getAttribute("data-type");

                el.addEventListener("click", async () => {
                    itemsEl.querySelectorAll(".explorer-item").forEach(i => i.classList.remove("selected"));
                    el.classList.add("selected");
                    selectedNode = await VFS.getNode(path);
                    renderPreviewPanel(selectedNode);
                });

                el.addEventListener("dblclick", async () => {
                    if (type === "folder") {
                        navigateTo(path);
                    } else {
                        await openAssociatedApp(path);
                    }
                });

                // HTML5 Drag Start
                el.addEventListener("dragstart", (e) => {
                    e.dataTransfer.setData("text/plain", path);
                    el.classList.add("dragging");
                });

                el.addEventListener("dragend", () => {
                    el.classList.remove("dragging");
                });

                // Drop Target if item is a folder
                if (type === "folder") {
                    el.addEventListener("dragover", (e) => {
                        e.preventDefault();
                        el.classList.add("drag-over");
                    });

                    el.addEventListener("dragleave", () => {
                        el.classList.remove("drag-over");
                    });

                    el.addEventListener("drop", async (e) => {
                        e.preventDefault();
                        el.classList.remove("drag-over");
                        const sourcePath = e.dataTransfer.getData("text/plain");
                        if (sourcePath && sourcePath !== path) {
                            try {
                                await VFS.moveNode(sourcePath, path);
                                notify(`Moved to ${VFS.getBasename(path)}`, "success");
                            } catch (err) {
                                notify(err.message, "error");
                            }
                        }
                    });
                }

                // Context Menu
                el.addEventListener("contextmenu", (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    showContextMenu(e.clientX, e.clientY, path, type);
                });
            });
        } catch (err) {
            itemsEl.innerHTML = `<div class="explorer-error">${err.message}</div>`;
        }
    };

    // File Preview & Metadata Renderer
    const renderPreviewPanel = (node) => {
        if (!node) {
            previewEl.innerHTML = `<div class="preview-empty">Select a file to preview</div>`;
            return;
        }

        const ext = node.name.split(".").pop().toLowerCase();
        let previewHtml = "";

        if (node.type === "folder") {
            previewHtml = `<div class="preview-icon-large">${ASSETS.icons.folder}</div>`;
        } else if (["jpg", "jpeg", "png", "webp", "gif"].includes(ext)) {
            previewHtml = `<img class="preview-media-img" src="${node.content}" alt="${node.name}" />`;
        } else if (["mp3", "wav", "ogg"].includes(ext)) {
            previewHtml = `<audio controls class="preview-audio-player" src="${node.content}"></audio>`;
        } else if (["mp4", "webm"].includes(ext)) {
            previewHtml = `<video controls class="preview-video-player" src="${node.content}"></video>`;
        } else {
            const truncated = (node.content || "").substring(0, 300);
            previewHtml = `<pre class="preview-text-box">${escapeHtml(truncated)}${node.content.length > 300 ? "..." : ""}</pre>`;
        }

        previewEl.innerHTML = `
            <div class="preview-stage">${previewHtml}</div>
            <div class="preview-meta-box">
                <div class="preview-filename">${node.name}</div>
                <div class="preview-meta-row"><span>Type:</span> <strong>${node.type === "folder" ? "Folder" : node.mime || ext.toUpperCase()}</strong></div>
                <div class="preview-meta-row"><span>Size:</span> <strong>${formatSize(node.size)}</strong></div>
                <div class="preview-meta-row"><span>Path:</span> <strong class="preview-path">${node.path}</strong></div>
                <div class="preview-meta-row"><span>Modified:</span> <strong>${new Date(node.modified).toLocaleTimeString()}</strong></div>
            </div>
        `;
    };

    const escapeHtml = (str) => {
        return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    };

    const formatSize = (bytes) => {
        if (!bytes) return "0 B";
        const k = 1024;
        const sizes = ["B", "KB", "MB", "GB"];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
    };

    const openAssociatedApp = async (filePath) => {
        const ext = filePath.split(".").pop().toLowerCase();

        if (["html", "css", "js", "json"].includes(ext)) launchEditor(filePath);
        else if (["jpg", "jpeg", "png", "webp", "gif"].includes(ext)) launchGallery(filePath);
        else if (["mp3", "wav", "ogg"].includes(ext)) launchMusic(filePath);
        else if (["mp4", "webm"].includes(ext)) launchVideo(filePath);
        else launchNotes(filePath);
    };

    // Navigation Controls
    backBtn.onclick = () => {
        if (historyIdx > 0) { historyIdx--; currentDir = history[historyIdx]; updateNavState(); renderContent(); }
    };
    fwdBtn.onclick = () => {
        if (historyIdx < history.length - 1) { historyIdx++; currentDir = history[historyIdx]; updateNavState(); renderContent(); }
    };
    upBtn.onclick = () => {
        const parent = VFS.getParentPath(currentDir);
        if (parent) navigateTo(parent);
    };
    viewToggleBtn.onclick = () => {
        viewMode = viewMode === "grid" ? "list" : "grid";
        renderContent();
    };

    newFolderBtn.onclick = async () => {
        const name = prompt("Enter new folder name:", "New Folder");
        if (name) {
            try {
                await VFS.createDirectory(`${currentDir}/${name}`);
                notify(`Folder created: ${name}`, "success");
            } catch (err) { notify(err.message, "error"); }
        }
    };

    newFileBtn.onclick = async () => {
        const name = prompt("Enter new file name:", "untitled.txt");
        if (name) {
            try {
                await VFS.createFile(`${currentDir}/${name}`, "");
                notify(`File created: ${name}`, "success");
            } catch (err) { notify(err.message, "error"); }
        }
    };

    searchInput.oninput = (e) => renderContent(e.target.value);

    // Context Menu for File Items
    const showContextMenu = (x, y, targetPath, type) => {
        let menu = document.getElementById("vfs-context-menu");
        if (!menu) {
            menu = document.createElement("div");
            menu.id = "vfs-context-menu";
            menu.className = "nexus-context-menu";
            document.body.appendChild(menu);
        }

        menu.style.left = `${x}px`;
        menu.style.top = `${y}px`;
        menu.classList.add("active");

        menu.innerHTML = `
            <div class="ctx-item" id="ctx-open">Open</div>
            <div class="ctx-divider"></div>
            <div class="ctx-item" id="ctx-copy">Copy</div>
            <div class="ctx-item" id="ctx-cut">Cut</div>
            <div class="ctx-item" id="ctx-rename">Rename</div>
            <div class="ctx-divider"></div>
            <div class="ctx-item ctx-danger" id="ctx-delete">Delete</div>
        `;

        const dismiss = () => menu.classList.remove("active");
        document.addEventListener("click", dismiss, { once: true });

        menu.querySelector("#ctx-open").onclick = async () => {
            dismiss();
            if (type === "folder") navigateTo(targetPath);
            else await openAssociatedApp(targetPath);
        };

        menu.querySelector("#ctx-copy").onclick = () => {
            dismiss();
            clipboard = { action: "copy", path: targetPath };
            notify(`Copied to clipboard`, "info");
        };

        menu.querySelector("#ctx-cut").onclick = () => {
            dismiss();
            clipboard = { action: "cut", path: targetPath };
            notify(`Cut to clipboard`, "info");
        };

        menu.querySelector("#ctx-rename").onclick = async () => {
            dismiss();
            const oldName = VFS.getBasename(targetPath);
            const newName = prompt("Rename item:", oldName);
            if (newName && newName !== oldName) {
                try {
                    await VFS.renameNode(targetPath, newName);
                    notify("Renamed successfully", "success");
                } catch (err) { notify(err.message, "error"); }
            }
        };

        menu.querySelector("#ctx-delete").onclick = async () => {
            dismiss();
            if (confirm(`Are you sure you want to delete ${VFS.getBasename(targetPath)}?`)) {
                try {
                    await VFS.deleteNode(targetPath);
                    notify("Item deleted", "success");
                } catch (err) { notify(err.message, "error"); }
            }
        };
    };

    const unsubVFS = OSBus.on("vfs:changed", () => renderContent(searchInput.value));

    win.onClose = () => {
        unsubVFS();
        app.destroy();
    };

    updateNavState();
    renderContent();
}
