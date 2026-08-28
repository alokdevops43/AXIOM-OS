/**
 * NEXUS OS — Music Player Application
 * HTML5 Audio & Web Audio API integration with animated Canvas audio frequency visualizer,
 * playlist engine, seek controls, and NexusApp lifecycle resource cleanup.
 */

import { NexusApp } from "../app-lifecycle.js";
import { ASSETS, handleImgError } from "../assets.js";
import { VFS } from "../filesystem.js";
import { WM } from "../window-manager.js";

export function launchMusic(initialTrackUrl = null) {
    const existing = Array.from(WM.windows.values()).find(w => w.appId === "music");
    if (existing) {
        WM.focusWindow(existing.id);
        if (initialTrackUrl) existing.loadTrack(initialTrackUrl);
        return;
    }

    const app = new NexusApp("music", "Music");

    const win = WM.createWindow({
        appId: "music",
        title: "NEXUS Sound",
        width: 720,
        height: 460,
        appInstance: app
    });

    app.windowInstance = win;

    const defaultTracks = [ASSETS.media.demoTrack1, ASSETS.media.demoTrack2];
    let playlist = [...defaultTracks];
    let currentIdx = 0;
    let isPlaying = false;
    let isRepeat = false;
    let isShuffle = false;

    let audioElement = new Audio();
    audioElement.crossOrigin = "anonymous";

    let audioCtx = null;
    let analyser = null;

    win.bodyElement.innerHTML = `
        <div class="music-app">
            <div class="music-main-panel">
                <div class="music-album-art">
                    <img id="music-cover-${win.id}" src="${playlist[0].cover}" alt="Album Art" />
                    <canvas id="music-visualizer-${win.id}" class="music-visualizer-canvas"></canvas>
                </div>

                <div class="music-meta-panel">
                    <div class="music-track-title" id="music-title-${win.id}">${playlist[0].title}</div>
                    <div class="music-track-artist" id="music-artist-${win.id}">${playlist[0].artist}</div>

                    <div class="music-seek-bar-wrap">
                        <span id="music-curr-time-${win.id}">0:00</span>
                        <input type="range" class="music-seek-bar" id="music-seek-${win.id}" min="0" max="100" value="0" />
                        <span id="music-dur-time-${win.id}">0:00</span>
                    </div>

                    <div class="music-controls">
                        <button class="music-btn btn-shuffle" title="Shuffle">🔀</button>
                        <button class="music-btn btn-prev" title="Previous">⏮</button>
                        <button class="music-btn btn-play" id="music-play-btn-${win.id}" title="Play/Pause">▶</button>
                        <button class="music-btn btn-next" title="Next">⏭</button>
                        <button class="music-btn btn-repeat" title="Repeat">🔁</button>
                    </div>

                    <div class="music-volume-wrap">
                        <span>🔊</span>
                        <input type="range" class="music-vol-bar" id="music-vol-${win.id}" min="0" max="1" step="0.05" value="0.8" />
                    </div>
                </div>
            </div>

            <div class="music-playlist-panel">
                <div class="playlist-title">PLAYLIST</div>
                <div class="playlist-items" id="music-playlist-${win.id}"></div>
            </div>
        </div>
    `;

    const coverImg = win.bodyElement.querySelector(`#music-cover-${win.id}`);
    const titleEl = win.bodyElement.querySelector(`#music-title-${win.id}`);
    const artistEl = win.bodyElement.querySelector(`#music-artist-${win.id}`);
    const currTimeEl = win.bodyElement.querySelector(`#music-curr-time-${win.id}`);
    const durTimeEl = win.bodyElement.querySelector(`#music-dur-time-${win.id}`);
    const seekBar = win.bodyElement.querySelector(`#music-seek-${win.id}`);
    const volBar = win.bodyElement.querySelector(`#music-vol-${win.id}`);
    const playBtn = win.bodyElement.querySelector(`#music-play-btn-${win.id}`);
    const playlistEl = win.bodyElement.querySelector(`#music-playlist-${win.id}`);
    const canvas = win.bodyElement.querySelector(`#music-visualizer-${win.id}`);
    const ctx = canvas.getContext("2d");

    coverImg.onerror = () => handleImgError(coverImg, "audioCover");

    const initVisualizer = () => {
        if (audioCtx) return;
        try {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            const source = audioCtx.createMediaElementSource(audioElement);
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 64;

            source.connect(analyser);
            analyser.connect(audioCtx.destination);

            renderVisualizer();
        } catch {}
    };

    const renderVisualizer = () => {
        if (!analyser) return;
        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);

        const draw = () => {
            app.addAnimFrame(draw);
            analyser.getByteFrequencyData(dataArray);

            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const barWidth = (canvas.width / bufferLength) * 2;
            let barX = 0;

            for (let i = 0; i < bufferLength; i++) {
                const barHeight = (dataArray[i] / 255) * canvas.height;
                ctx.fillStyle = `rgba(56, 189, 248, ${0.4 + (dataArray[i] / 255) * 0.6})`;
                ctx.fillRect(barX, canvas.height - barHeight, barWidth - 2, barHeight);
                barX += barWidth;
            }
        };

        draw();
    };

    const formatTime = (secs) => {
        if (isNaN(secs)) return "0:00";
        const m = Math.floor(secs / 60);
        const s = Math.floor(secs % 60);
        return `${m}:${s < 10 ? "0" : ""}${s}`;
    };

    const renderPlaylist = () => {
        playlistEl.innerHTML = playlist.map((t, idx) => `
            <div class="playlist-item ${idx === currentIdx ? "active" : ""}" data-idx="${idx}">
                <div class="pl-name">${t.title}</div>
                <div class="pl-artist">${t.artist}</div>
            </div>
        `).join("");

        playlistEl.querySelectorAll(".playlist-item").forEach(item => {
            item.onclick = () => {
                const idx = parseInt(item.getAttribute("data-idx"));
                playTrack(idx);
            };
        });
    };

    const loadTrack = async (urlOrPath) => {
        if (typeof urlOrPath === "string" && urlOrPath.startsWith("/NEXUS")) {
            const node = await VFS.getNode(urlOrPath);
            if (node) {
                playlist.unshift({
                    title: node.name,
                    artist: "VFS Library",
                    album: "Local Audio",
                    url: node.content,
                    cover: ASSETS.media.demoTrack1.cover
                });
                currentIdx = 0;
            }
        }
        playTrack(currentIdx);
    };

    win.loadTrack = loadTrack;

    const playTrack = (idx) => {
        currentIdx = idx;
        const track = playlist[currentIdx];
        if (!track) return;

        titleEl.textContent = track.title;
        artistEl.textContent = track.artist;
        coverImg.src = track.cover;
        audioElement.src = track.url;

        renderPlaylist();
        audioElement.play().then(() => {
            isPlaying = true;
            playBtn.textContent = "⏸";
            initVisualizer();
        }).catch(() => {
            isPlaying = false;
            playBtn.textContent = "▶";
        });
    };

    playBtn.onclick = () => {
        if (isPlaying) {
            audioElement.pause();
            isPlaying = false;
            playBtn.textContent = "▶";
        } else {
            audioElement.play().then(() => {
                isPlaying = true;
                playBtn.textContent = "⏸";
                initVisualizer();
            });
        }
    };

    win.bodyElement.querySelector(".btn-next").onclick = () => {
        currentIdx = isShuffle ? Math.floor(Math.random() * playlist.length) : (currentIdx + 1) % playlist.length;
        playTrack(currentIdx);
    };

    win.bodyElement.querySelector(".btn-prev").onclick = () => {
        currentIdx = (currentIdx - 1 + playlist.length) % playlist.length;
        playTrack(currentIdx);
    };

    app.addDisposableListener(audioElement, "timeupdate", () => {
        if (!isNaN(audioElement.duration)) {
            seekBar.value = (audioElement.currentTime / audioElement.duration) * 100;
            currTimeEl.textContent = formatTime(audioElement.currentTime);
            durTimeEl.textContent = formatTime(audioElement.duration);
        }
    });

    seekBar.oninput = (e) => {
        if (!isNaN(audioElement.duration)) audioElement.currentTime = (e.target.value / 100) * audioElement.duration;
    };

    volBar.oninput = (e) => { audioElement.volume = parseFloat(e.target.value); };

    app.addDisposableListener(audioElement, "ended", () => {
        if (isRepeat) { audioElement.currentTime = 0; audioElement.play(); }
        else win.bodyElement.querySelector(".btn-next").click();
    });

    win.onClose = () => {
        audioElement.pause();
        audioElement.src = "";
        if (audioCtx) {
            try { audioCtx.close(); } catch {}
        }
        app.destroy();
    };

    renderPlaylist();
    if (initialTrackUrl) loadTrack(initialTrackUrl);
}
