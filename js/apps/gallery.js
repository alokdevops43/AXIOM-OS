/**
 * NEXUS OS — Gallery & Image Viewer Application
 * Features image rendering from VFS, remote URLs, local user files, zoom (10%-500%),
 * 90-degree rotation, fit-to-screen, image metadata inspector, and image failover.
 */

import { NexusApp } from "../app-lifecycle.js";
import { VFS } from "../filesystem.js";
import { WM } from "../window-manager.js";
import { ASSETS, handleImgError } from "../assets.js";
import { notify } from "../notifications.js";

export function launchGallery(initialPath = null) {
    const existing = Array.from(WM.windows.values()).find(w => w.appId === "gallery");
    if (existing) {
        WM.focusWindow(existing.id);
        if (initialPath) existing.loadImage(initialPath);
        return;
    }

    const app = new NexusApp("gallery", "Gallery");

    const win = WM.createWindow({
        appId: "gallery",
        title: "NEXUS Gallery",
        width: 760,
        height: 520,
        appInstance: app
    });

    app.windowInstance = win;

    let currentSrc = initialPath || ASSETS.wallpapers.default;
    let zoomLevel = 1.0;
    let rotation = 0;

    win.bodyElement.innerHTML = `
        <div class="gallery-app">
            <div class="gallery-toolbar">
                <button class="gal-btn btn-zoom-in" title="Zoom In">+</button>
                <button class="gal-btn btn-zoom-out" title="Zoom Out">&minus;</button>
                <button class="gal-btn btn-reset-zoom" title="Reset Zoom">100%</button>
                <button class="gal-btn btn-rotate" title="Rotate 90°">&#8635;</button>
                <button class="gal-btn btn-open-local" title="Open Local Image">Open File</button>
                <span class="gal-zoom-display" id="gal-zoom-val-${win.id}">100%</span>
            </div>

            <div class="gallery-stage" id="gal-stage-${win.id}">
                <img id="gal-img-${win.id}" class="gallery-image" src="" alt="Viewer" />
            </div>

            <div class="gallery-statusbar">
                <span id="gal-info-${win.id}">Loading Image...</span>
            </div>
        </div>
    `;

    const imgEl = win.bodyElement.querySelector(`#gal-img-${win.id}`);
    const zoomValEl = win.bodyElement.querySelector(`#gal-zoom-val-${win.id}`);
    const infoEl = win.bodyElement.querySelector(`#gal-info-${win.id}`);

    imgEl.onerror = () => handleImgError(imgEl, "image");

    const applyTransform = () => {
        imgEl.style.transform = `scale(${zoomLevel}) rotate(${rotation}deg)`;
        zoomValEl.textContent = `${Math.round(zoomLevel * 100)}%`;
    };

    const loadImage = async (srcOrVFSPath) => {
        try {
            zoomLevel = 1.0;
            rotation = 0;

            if (srcOrVFSPath.startsWith("/NEXUS")) {
                const node = await VFS.getNode(srcOrVFSPath);
                if (node && node.type === "file") {
                    imgEl.src = node.content;
                    infoEl.textContent = `${node.name} | ${node.mime} | ${Math.round(node.size / 1024)} KB`;
                } else throw new Error("File not found");
            } else {
                imgEl.src = srcOrVFSPath;
                infoEl.textContent = `Remote Image | ${srcOrVFSPath}`;
            }

            imgEl.onload = () => {
                infoEl.textContent += ` | ${imgEl.naturalWidth}x${imgEl.naturalHeight} px`;
                applyTransform();
            };
        } catch (err) { notify(`Image load error: ${err.message}`, "error"); }
    };

    win.loadImage = loadImage;

    win.bodyElement.querySelector(".btn-zoom-in").onclick = () => { zoomLevel = Math.min(5.0, zoomLevel + 0.25); applyTransform(); };
    win.bodyElement.querySelector(".btn-zoom-out").onclick = () => { zoomLevel = Math.max(0.1, zoomLevel - 0.25); applyTransform(); };
    win.bodyElement.querySelector(".btn-reset-zoom").onclick = () => { zoomLevel = 1.0; rotation = 0; applyTransform(); };
    win.bodyElement.querySelector(".btn-rotate").onclick = () => { rotation = (rotation + 90) % 360; applyTransform(); };

    win.bodyElement.querySelector(".btn-open-local").onclick = () => {
        const fileInput = document.createElement("input");
        fileInput.type = "file";
        fileInput.accept = "image/*";
        fileInput.onchange = (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (ev) => {
                    imgEl.src = ev.target.result;
                    infoEl.textContent = `${file.name} | ${file.type} | ${Math.round(file.size / 1024)} KB`;
                    applyTransform();
                };
                reader.readAsDataURL(file);
            }
        };
        fileInput.click();
    };

    win.onClose = () => app.destroy();

    loadImage(currentSrc);
}
