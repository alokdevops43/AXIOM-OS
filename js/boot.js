/**
 * NEXUS OS — 3D Boot Engine & Resource Disposal
 * Renders a 1-second 3D boot sequence using Three.js followed by a complete
 * WebGL/GPU resource cleanup and memory disposal pass.
 */

export class BootSequence {
    constructor() {
        this.bootOverlay = null;
        this.canvas = null;
        this.renderer = null;
        this.scene = null;
        this.camera = null;
        this.cube = null;
        this.particles = null;
        this.animationFrameId = null;
        this.geometry = null;
        this.material = null;
        this.particleGeo = null;
        this.particleMat = null;
    }

    async run() {
        this.bootOverlay = document.getElementById("boot-overlay");
        this.canvas = document.getElementById("boot-canvas");

        const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        if (prefersReducedMotion || typeof THREE === "undefined") {
            await this.runCSSFallbackBoot();
        } else {
            await this.run3DBoot();
        }
    }

    async run3DBoot() {
        return new Promise((resolve) => {
            const width = window.innerWidth;
            const height = window.innerHeight;

            this.scene = new THREE.Scene();
            this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
            this.camera.position.z = 5;

            this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
            this.renderer.setSize(width, height);
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

            // Central Monolith Geometry
            this.geometry = new THREE.IcosahedronGeometry(1.4, 1);
            this.material = new THREE.MeshBasicMaterial({
                color: 0x38bdf8,
                wireframe: true,
                transparent: true,
                opacity: 0.85
            });
            this.cube = new THREE.Mesh(this.geometry, this.material);
            this.scene.add(this.cube);

            // Ambient Particles
            const particleCount = 120;
            this.particleGeo = new THREE.BufferGeometry();
            const positions = new Float32Array(particleCount * 3);

            for (let i = 0; i < particleCount * 3; i += 3) {
                positions[i] = (Math.random() - 0.5) * 12;
                positions[i + 1] = (Math.random() - 0.5) * 12;
                positions[i + 2] = (Math.random() - 0.5) * 12;
            }

            this.particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
            this.particleMat = new THREE.PointsMaterial({
                color: 0x818cf8,
                size: 0.04,
                transparent: true,
                opacity: 0.6
            });

            this.particles = new THREE.Points(this.particleGeo, this.particleMat);
            this.scene.add(this.particles);

            const startTime = performance.now();
            const duration = 1100; // ~1.1s boot time

            const animate = (time) => {
                const elapsed = time - startTime;
                const progress = Math.min(elapsed / duration, 1.0);

                if (this.cube) {
                    this.cube.rotation.x += 0.015;
                    this.cube.rotation.y += 0.02;
                    this.cube.scale.setScalar(1.0 + Math.sin(progress * Math.PI) * 0.15);
                }

                if (this.particles) {
                    this.particles.rotation.y += 0.005;
                }

                if (progress > 0.6) {
                    const factor = (progress - 0.6) / 0.4;
                    this.camera.position.z = 5 - factor * 3.5;
                    if (this.material) this.material.opacity = 0.85 * (1 - factor);
                    if (this.particleMat) this.particleMat.opacity = 0.6 * (1 - factor);
                }

                this.renderer.render(this.scene, this.camera);

                if (progress < 1.0) {
                    this.animationFrameId = requestAnimationFrame(animate);
                } else {
                    cancelAnimationFrame(this.animationFrameId);
                    this.triggerDesktopReveal(resolve);
                }
            };

            this.animationFrameId = requestAnimationFrame(animate);
        });
    }

    async runCSSFallbackBoot() {
        return new Promise((resolve) => {
            setTimeout(() => {
                this.triggerDesktopReveal(resolve);
            }, 1000);
        });
    }

    triggerDesktopReveal(resolve) {
        if (this.bootOverlay) {
            this.bootOverlay.classList.add("boot-transition-out");
            setTimeout(() => {
                this.bootOverlay.style.display = "none";
                this.dispose3DResources();
                resolve();
            }, 600);
        } else {
            this.dispose3DResources();
            resolve();
        }
    }

    // Complete Three.js Resource Disposal
    dispose3DResources() {
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
        }

        if (this.geometry) this.geometry.dispose();
        if (this.material) this.material.dispose();
        if (this.particleGeo) this.particleGeo.dispose();
        if (this.particleMat) this.particleMat.dispose();

        if (this.renderer) {
            this.renderer.dispose();
            this.renderer.forceContextLoss();
            if (this.renderer.domElement && this.renderer.domElement.parentNode) {
                this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
            }
        }

        this.scene = null;
        this.camera = null;
        this.renderer = null;
        console.log("[BootEngine] Three.js WebGL GPU resources successfully disposed.");
    }
}
