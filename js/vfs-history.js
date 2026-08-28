/**
 * NEXUS OS — VFS Undo / Redo History Stack
 * Tracks filesystem operations (create, delete, rename, move, copy) and supports global Ctrl+Z / Ctrl+Shift+Z.
 */

import { VFS } from "./filesystem.js";
import { OSBus } from "./events.js";
import { notify } from "./notifications.js";

class VFSHistoryStack {
    constructor() {
        this.undoStack = [];
        this.redoStack = [];
        this.maxSize = 50;
        this.isExecutingHistory = false;
    }

    pushAction(actionObj) {
        if (this.isExecutingHistory) return;
        this.undoStack.push(actionObj);
        if (this.undoStack.length > this.maxSize) {
            this.undoStack.shift();
        }
        this.redoStack = []; // Clear redo on new action
    }

    async undo() {
        if (this.undoStack.length === 0) {
            notify("Nothing to undo in VFS", "info");
            return;
        }

        const action = this.undoStack.pop();
        this.isExecutingHistory = true;

        try {
            switch (action.type) {
                case "create":
                case "mkdir":
                    await VFS.deleteNode(action.path);
                    notify(`Undo: Deleted ${VFS.getBasename(action.path)}`, "info");
                    break;

                case "delete":
                    if (action.savedNode) {
                        await VFS.createFile(action.savedNode.path, action.savedNode.content, action.savedNode.mime);
                        notify(`Undo: Restored ${action.savedNode.name}`, "info");
                    }
                    break;

                case "rename":
                    await VFS.renameNode(action.targetPath, action.oldName);
                    notify(`Undo: Renamed back to ${action.oldName}`, "info");
                    break;

                case "move":
                    await VFS.moveNode(action.targetPath, action.sourceParent);
                    notify(`Undo: Moved back to ${action.sourceParent}`, "info");
                    break;
            }

            this.redoStack.push(action);
        } catch (err) {
            notify(`VFS Undo failed: ${err.message}`, "error");
        } finally {
            this.isExecutingHistory = false;
        }
    }

    async redo() {
        if (this.redoStack.length === 0) {
            notify("Nothing to redo in VFS", "info");
            return;
        }

        const action = this.redoStack.pop();
        this.isExecutingHistory = true;

        try {
            switch (action.type) {
                case "create":
                case "mkdir":
                    if (action.savedNode) {
                        await VFS.createFile(action.savedNode.path, action.savedNode.content, action.savedNode.mime);
                    }
                    break;

                case "delete":
                    await VFS.deleteNode(action.path);
                    break;

                case "rename":
                    await VFS.renameNode(action.oldPath, action.newName);
                    break;

                case "move":
                    await VFS.moveNode(action.sourcePath, action.targetDir);
                    break;
            }

            this.undoStack.push(action);
            notify(`Redo completed: ${action.type}`, "info");
        } catch (err) {
            notify(`VFS Redo failed: ${err.message}`, "error");
        } finally {
            this.isExecutingHistory = false;
        }
    }
}

export const VFSHistory = new VFSHistoryStack();
