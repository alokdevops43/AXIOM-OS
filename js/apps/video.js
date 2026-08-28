/**
 * NEXUS OS — Video Player Application
 * Custom video player with timeline controls, speed selector, Picture-in-Picture,
 * Fullscreen, and NexusApp lifecycle cleanup.
 */

import { NexusApp } from "../app-lifecycle.js";
import { ASSETS } from "../assets.js";
import { VFS } from "../filesystem.js";
import { WM } from "../window-manager.js";

export function launchVideo(initialVideoUrl = null) {
    const existing = Array.from(WM.windows.values()).find(w => w.appId === "video");
    if (existing) {
        WM.focusWindow(existing.id);
        if (initialVideoUrl) existing.loadVideo(initialVideoUrl);
        return;
    }

    const app = new NexusApp("video", "Cinema");

    const win = WM.createWindow({
        appId: "video",
        title: "NEXUS Cinema",
        width: 840,
        height: 520,
        appInstance: app
    });

    app.windowInstance = win;

    let currentSrc = initialVideoUrl || ASSETS.media.demoVideo.url;

    win.bodyElement.innerHTML = `
        <div class="video-app">
            <div class="video-container" id="vid-wrap-${win.id}">
                <video id="vid-element-${win.id}" class="video-element" poster="${ASSETS.media.demoVideo.poster}">
                    <source src="${currentSrc}" type="video/mp4" />
                </video>

                <div class="video-controls-overlay">
                    <div class="video-timeline-wrap">
                        <input type="range" class="video-seek-bar" id="vid-seek-${win.id}" min="0" max="100" value="0" />
                    </div>

                    <div class="video-controls-bar">
                        <div class="video-controls-left">
                            <button class="vid-btn btn-play" id="vid-play-${win.id}">▶</button>
                            <span class="video-time" id="vid-time-${win.id}">0:00 / 0:00</span>
                        </div>

                        <div class="video-controls-right">
                            <select class="vid-select" id="vid-speed-${win.id}">
                                <option value="0.5">0.5x</option>
                                <option value="1.0" selected>1.0x</option>
                                <option value="1.25">1.25x</option>
                                <option value="1.5">1.5x</option>
                                <option value="2.0">2.0x</option>
                            </select>
                            <button class="vid-btn btn-pip" id="vid-pip-${win.id}" title="Picture-in-Picture">📺</button>
                            <button class="vid-btn btn-fullscreen" id="vid-full-${win.id}" title="Fullscreen">⛶</button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;

    const videoEl = win.bodyElement.querySelector(`#vid-element-${win.id}`);
    const playBtn = win.bodyElement.querySelector(`#vid-play-${win.id}`);
    const seekBar = win.bodyElement.querySelector(`#vid-seek-${win.id}`);
    const timeEl = win.bodyElement.querySelector(`#vid-time-${win.id}`);
    const speedSelect = win.bodyElement.querySelector(`#vid-speed-${win.id}`);
    const pipBtn = win.bodyElement.querySelector(`#vid-pip-${win.id}`);
    const fullBtn = win.bodyElement.querySelector(`#vid-full-${win.id}`);
    const container = win.bodyElement.querySelector(`#vid-wrap-${win.id}`);

    const formatTime = (secs) => {
        if (isNaN(secs)) return "0:00";
        const m = Math.floor(secs / 60);
        const s = Math.floor(secs % 60);
        return `${m}:${s < 10 ? "0" : ""}${s}`;
    };

    const togglePlay = () => {
        if (videoEl.paused) {
            videoEl.play();
            playBtn.textContent = "⏸";
        } else {
            videoEl.pause();
            playBtn.textContent = "▶";
        }
    };

    const loadVideo = async (urlOrVFSPath) => {
        if (urlOrVFSPath.startsWith("/NEXUS")) {
            const node = await VFS.getNode(urlOrVFSPath);
            if (node && node.type === "file") videoEl.src = node.content;
        } else videoEl.src = urlOrVFSPath;

        videoEl.play().catch(() => {});
        playBtn.textContent = "⏸";
    };

    win.loadVideo = loadVideo;

    playBtn.onclick = () => togglePlay();
    videoEl.onclick = () => togglePlay();

    app.addDisposableListener(videoEl, "timeupdate", () => {
        if (!isNaN(videoEl.duration)) {
            seekBar.value = (videoEl.currentTime / videoEl.duration) * 100;
            timeEl.textContent = `${formatTime(videoEl.currentTime)} / ${formatTime(videoEl.duration)}`;
        }
    });

    seekBar.oninput = (e) => {
        if (!isNaN(videoEl.duration)) videoEl.currentTime = (e.target.value / 100) * videoEl.duration;
    };

    speedSelect.onchange = (e) => { videoEl.playbackRate = parseFloat(e.target.value); };

    pipBtn.onclick = async () => {
        try {
            if (document.pictureInPictureElement) await document.exitPictureInPicture();
            else if (document.pictureInPictureEnabled) await videoEl.requestPictureInPicture();
        } catch {}
    };

    fullBtn.onclick = () => {
        if (!document.fullscreenElement) container.requestFullscreen().catch(() => {});
        else document.exitFullscreen().catch(() => {});
    };

    win.onClose = () => {
        videoEl.pause();
        videoEl.src = "";
        app.destroy();
    };
}
