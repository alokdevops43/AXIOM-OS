/**
 * NEXUS OS — Main Application Entry Point
 * Imports Kernel and initializes operating system on DOM load.
 */

import { Kernel } from "./kernel.js";

document.addEventListener("DOMContentLoaded", () => {
    Kernel.boot().catch(err => {
        console.error("[NEXUS OS] Critical Kernel Boot Failure:", err);
    });
});
