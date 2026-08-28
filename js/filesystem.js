/**
 * NEXUS OS — Virtual Filesystem (VFS) Layer
 * Transaction-safe VFS engine managing directory trees, files, seeding, path resolution,
 * automatic collision handling, and Undo/Redo history stack integration.
 */

import { Storage } from "./storage.js";
import { OSBus } from "./events.js";
import { VFSHistory } from "./vfs-history.js";

export class VirtualFilesystem {
    constructor() {
        this.rootPath = "/NEXUS";
    }

    async init() {
        await Storage.init();
        const root = await Storage.getFSNode(this.rootPath);
        if (!root) {
            await this.seedDefaults();
        }
    }

    // Default VFS Seed Generator
    async seedDefaults() {
        console.log("[VFS] Seeding default virtual filesystem...");

        const now = Date.now();
        const defaultNodes = [
            { path: "/NEXUS", name: "NEXUS", parent: "", type: "folder", created: now, modified: now },
            
            // Subfolders
            { path: "/NEXUS/Documents", name: "Documents", parent: "/NEXUS", type: "folder", created: now, modified: now },
            { path: "/NEXUS/Pictures", name: "Pictures", parent: "/NEXUS", type: "folder", created: now, modified: now },
            { path: "/NEXUS/Music", name: "Music", parent: "/NEXUS", type: "folder", created: now, modified: now },
            { path: "/NEXUS/Projects", name: "Projects", parent: "/NEXUS", type: "folder", created: now, modified: now },

            // Documents
            {
                path: "/NEXUS/Documents/welcome.txt",
                name: "welcome.txt",
                parent: "/NEXUS/Documents",
                type: "file",
                content: "Welcome to NEXUS OS.\n\nAn elite, production-quality browser operating system built with Vanilla JS.\nUse the Terminal (Ctrl+Shift+T) or File Explorer (Ctrl+E) to explore.",
                size: 195,
                mime: "text/plain",
                created: now,
                modified: now
            },
            {
                path: "/NEXUS/Documents/system_specs.txt",
                name: "system_specs.txt",
                parent: "/NEXUS/Documents",
                type: "file",
                content: "OS: NEXUS OS v2.0\nKernel: Vanilla JS ES Modules\nStorage: IndexedDB Persistence\nGraphics: Three.js 3D Engine\nStatus: Online & Operational",
                size: 148,
                mime: "text/plain",
                created: now,
                modified: now
            },

            // Pictures
            {
                path: "/NEXUS/Pictures/neon_city.jpg",
                name: "neon_city.jpg",
                parent: "/NEXUS/Pictures",
                type: "file",
                content: "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1200&q=80",
                size: 204800,
                mime: "image/jpeg",
                created: now,
                modified: now
            },

            // Music
            {
                path: "/NEXUS/Music/cybernetic_horizon.mp3",
                name: "cybernetic_horizon.mp3",
                parent: "/NEXUS/Music",
                type: "file",
                content: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
                size: 3145728,
                mime: "audio/mp3",
                created: now,
                modified: now
            },

            // Projects
            {
                path: "/NEXUS/Projects/index.html",
                name: "index.html",
                parent: "/NEXUS/Projects",
                type: "file",
                content: "<!DOCTYPE html>\n<html>\n<head>\n  <title>Sample Project</title>\n</head>\n<body>\n  <h1>Hello from NEXUS OS!</h1>\n</body>\n</html>",
                size: 132,
                mime: "text/html",
                created: now,
                modified: now
            },
            {
                path: "/NEXUS/Projects/app.js",
                name: "app.js",
                parent: "/NEXUS/Projects",
                type: "file",
                content: "// Sample JS code inside NEXUS OS\nconsole.log('NEXUS project loaded successfully');",
                size: 84,
                mime: "text/javascript",
                created: now,
                modified: now
            }
        ];

        for (const node of defaultNodes) {
            await Storage.saveFSNode(node);
        }

        OSBus.emit("vfs:changed", { action: "seed", path: "/NEXUS" });
    }

    // Path Utilities
    normalizePath(path) {
        if (!path) return "/NEXUS";
        path = path.trim();
        if (!path.startsWith("/")) path = "/" + path;

        const parts = path.split("/").filter(Boolean);
        const resolved = [];

        for (const part of parts) {
            if (part === ".") continue;
            if (part === "..") {
                if (resolved.length > 0) resolved.pop();
            } else {
                resolved.push(part);
            }
        }

        const result = "/" + resolved.join("/");
        return result.startsWith("/NEXUS") ? result : "/NEXUS";
    }

    getParentPath(path) {
        const normalized = this.normalizePath(path);
        if (normalized === "/NEXUS") return "";
        const idx = normalized.lastIndexOf("/");
        return idx === 0 ? "/NEXUS" : normalized.substring(0, idx);
    }

    getBasename(path) {
        const normalized = this.normalizePath(path);
        const idx = normalized.lastIndexOf("/");
        return idx === -1 ? normalized : normalized.substring(idx + 1);
    }

    // Generate Collision-Free Unique Path
    async generateUniquePath(dirPath, filename) {
        const dirNorm = this.normalizePath(dirPath);
        let targetPath = this.normalizePath(`${dirNorm}/${filename}`);
        let existing = await this.getNode(targetPath);
        if (!existing) return targetPath;

        const extIdx = filename.lastIndexOf(".");
        const base = extIdx !== -1 ? filename.substring(0, extIdx) : filename;
        const ext = extIdx !== -1 ? filename.substring(extIdx) : "";

        let counter = 1;
        while (existing) {
            const candidateName = `${base} (${counter})${ext}`;
            targetPath = this.normalizePath(`${dirNorm}/${candidateName}`);
            existing = await this.getNode(targetPath);
            counter++;
        }

        return targetPath;
    }

    // Operations
    async getNode(path) {
        const norm = this.normalizePath(path);
        return await Storage.getFSNode(norm);
    }

    async readDirectory(path) {
        const norm = this.normalizePath(path);
        const dir = await this.getNode(norm);
        if (!dir || dir.type !== "folder") {
            throw new Error(`Not a directory: ${path}`);
        }
        return await Storage.getFSChildren(norm);
    }

    async createDirectory(path) {
        const norm = this.normalizePath(path);
        const existing = await this.getNode(norm);
        if (existing) {
            throw new Error(`File or directory already exists: ${path}`);
        }

        const parentPath = this.getParentPath(norm);
        if (parentPath) {
            const parentNode = await this.getNode(parentPath);
            if (!parentNode || parentNode.type !== "folder") {
                throw new Error(`Parent directory does not exist: ${parentPath}`);
            }
        }

        const name = this.getBasename(norm);
        const now = Date.now();
        const folderNode = {
            path: norm,
            name,
            parent: parentPath,
            type: "folder",
            created: now,
            modified: now
        };

        await Storage.saveFSNode(folderNode);
        VFSHistory.pushAction({ type: "mkdir", path: norm, savedNode: folderNode });
        OSBus.emit("vfs:changed", { action: "mkdir", path: norm });
        return folderNode;
    }

    async createFile(path, content = "", mime = "text/plain") {
        const norm = this.normalizePath(path);
        const existing = await this.getNode(norm);
        if (existing) {
            throw new Error(`File already exists: ${path}`);
        }

        const parentPath = this.getParentPath(norm);
        const parentNode = await this.getNode(parentPath);
        if (!parentNode || parentNode.type !== "folder") {
            throw new Error(`Parent directory does not exist: ${parentPath}`);
        }

        const name = this.getBasename(norm);
        const now = Date.now();
        const fileNode = {
            path: norm,
            name,
            parent: parentPath,
            type: "file",
            content,
            size: new Blob([content]).size,
            mime,
            created: now,
            modified: now
        };

        await Storage.saveFSNode(fileNode);
        VFSHistory.pushAction({ type: "create", path: norm, savedNode: fileNode });
        OSBus.emit("vfs:changed", { action: "create", path: norm });
        return fileNode;
    }

    async writeFile(path, content) {
        const norm = this.normalizePath(path);
        let node = await this.getNode(norm);
        const now = Date.now();

        if (!node) {
            return await this.createFile(norm, content);
        }

        if (node.type !== "file") {
            throw new Error(`Cannot write to a folder: ${path}`);
        }

        node.content = content;
        node.size = new Blob([content]).size;
        node.modified = now;

        await Storage.saveFSNode(node);
        OSBus.emit("vfs:changed", { action: "write", path: norm });
        return node;
    }

    async readFile(path) {
        const norm = this.normalizePath(path);
        const node = await this.getNode(norm);
        if (!node) {
            throw new Error(`File not found: ${path}`);
        }
        if (node.type !== "file") {
            throw new Error(`Cannot read directory: ${path}`);
        }
        return node.content;
    }

    async deleteNode(path) {
        const norm = this.normalizePath(path);
        if (norm === "/NEXUS") {
            throw new Error("Cannot delete root directory.");
        }

        const node = await this.getNode(norm);
        if (!node) {
            throw new Error(`Path not found: ${path}`);
        }

        if (node.type === "folder") {
            const children = await Storage.getFSChildren(norm);
            for (const child of children) {
                await this.deleteNode(child.path);
            }
        }

        await Storage.deleteFSNode(norm);
        VFSHistory.pushAction({ type: "delete", path: norm, savedNode: node });
        OSBus.emit("vfs:changed", { action: "delete", path: norm });
    }

    async renameNode(path, newName) {
        const norm = this.normalizePath(path);
        if (norm === "/NEXUS") {
            throw new Error("Cannot rename root directory.");
        }

        const node = await this.getNode(norm);
        if (!node) {
            throw new Error(`Path not found: ${path}`);
        }

        const oldName = node.name;
        const parentPath = node.parent;
        const targetPath = this.normalizePath(`${parentPath}/${newName}`);

        const existing = await this.getNode(targetPath);
        if (existing) {
            throw new Error(`Destination already exists: ${targetPath}`);
        }

        if (node.type === "folder") {
            const children = await Storage.getFSChildren(norm);
            for (const child of children) {
                await this.moveNode(child.path, targetPath);
            }
        }

        await Storage.deleteFSNode(norm);

        node.path = targetPath;
        node.name = newName;
        node.modified = Date.now();

        await Storage.saveFSNode(node);
        VFSHistory.pushAction({ type: "rename", oldPath: norm, targetPath, oldName, newName });
        OSBus.emit("vfs:changed", { action: "rename", path: targetPath });
        return node;
    }

    async copyNode(sourcePath, targetDirPath) {
        const srcNorm = this.normalizePath(sourcePath);
        const tgtDirNorm = this.normalizePath(targetDirPath);

        const srcNode = await this.getNode(srcNorm);
        if (!srcNode) throw new Error(`Source not found: ${sourcePath}`);

        const tgtDir = await this.getNode(tgtDirNorm);
        if (!tgtDir || tgtDir.type !== "folder") {
            throw new Error(`Target is not a directory: ${targetDirPath}`);
        }

        // Automatic collision resolution
        const newPath = await this.generateUniquePath(tgtDirNorm, srcNode.name);
        const now = Date.now();

        if (srcNode.type === "file") {
            const copy = {
                ...srcNode,
                path: newPath,
                name: this.getBasename(newPath),
                parent: tgtDirNorm,
                created: now,
                modified: now
            };
            await Storage.saveFSNode(copy);
        } else {
            await this.createDirectory(newPath);
            const children = await Storage.getFSChildren(srcNorm);
            for (const child of children) {
                await this.copyNode(child.path, newPath);
            }
        }

        OSBus.emit("vfs:changed", { action: "copy", path: newPath });
        return newPath;
    }

    async moveNode(sourcePath, targetDirPath) {
        const srcNorm = this.normalizePath(sourcePath);
        const tgtDirNorm = this.normalizePath(targetDirPath);

        if (srcNorm === tgtDirNorm) return;
        if (tgtDirNorm.startsWith(srcNorm)) {
            throw new Error("Cannot move folder into a subfolder of itself");
        }

        const newPath = await this.copyNode(sourcePath, targetDirPath);
        await this.deleteNode(sourcePath);

        VFSHistory.pushAction({ type: "move", sourcePath: srcNorm, targetPath: newPath, sourceParent: this.getParentPath(srcNorm) });
        OSBus.emit("vfs:changed", { action: "move", path: targetDirPath });
    }

    async searchNodes(query, startPath = "/NEXUS") {
        const allNodes = await Storage.getAllFSNodes();
        const q = query.toLowerCase();
        const normStart = this.normalizePath(startPath);

        return allNodes.filter(node => 
            node.path.startsWith(normStart) && node.name.toLowerCase().includes(q)
        );
    }

    async resetFS() {
        await Storage.clearFS();
        await this.seedDefaults();
        OSBus.emit("vfs:changed", { action: "reset", path: "/NEXUS" });
    }
}

export const VFS = new VirtualFilesystem();
