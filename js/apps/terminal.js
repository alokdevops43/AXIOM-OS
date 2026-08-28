/**
 * NEXUS OS — Terminal Application
 * Real terminal simulator connected to the IndexedDB Virtual Filesystem (VFS).
 * Integrated with NexusApp lifecycle and ProcessManager.
 */

import { NexusApp } from "../app-lifecycle.js";
import { VFS } from "../filesystem.js";
import { WM } from "../window-manager.js";

export function launchTerminal(initialPath = "/NEXUS") {
    const existing = Array.from(WM.windows.values()).find(w => w.appId === "terminal");
    if (existing) {
        WM.focusWindow(existing.id);
        return;
    }

    const app = new NexusApp("terminal", "Terminal");

    const win = WM.createWindow({
        appId: "terminal",
        title: "NEXUS Terminal",
        width: 760,
        height: 480,
        appInstance: app
    });

    app.windowInstance = win;

    let currentDir = VFS.normalizePath(initialPath);
    let history = [];
    let historyIdx = -1;

    win.bodyElement.innerHTML = `
        <div class="terminal-app">
            <div class="terminal-banner">
                NEXUS OS Terminal Simulator v2.0 (x86_64-vanilla-js)
                Type 'help' to view available VFS commands.
            </div>
            <div class="terminal-output" id="term-output-${win.id}"></div>
            <div class="terminal-input-line">
                <span class="terminal-prompt" id="term-prompt-${win.id}">nexus@os:${currentDir}$</span>
                <input type="text" class="terminal-input" id="term-input-${win.id}" autocomplete="off" spellcheck="false" />
            </div>
        </div>
    `;

    const outputEl = win.bodyElement.querySelector(`#term-output-${win.id}`);
    const promptEl = win.bodyElement.querySelector(`#term-prompt-${win.id}`);
    const inputEl = win.bodyElement.querySelector(`#term-input-${win.id}`);

    app.addDisposableListener(win.bodyElement, "click", () => inputEl.focus());
    setTimeout(() => inputEl.focus(), 50);

    const updatePrompt = () => { promptEl.textContent = `nexus@os:${currentDir}$`; };

    const appendLine = (text, className = "") => {
        const line = document.createElement("div");
        line.className = `term-line ${className}`;
        line.textContent = text;
        outputEl.appendChild(line);
        outputEl.scrollTop = outputEl.scrollHeight;
    };

    const appendHTML = (html) => {
        const line = document.createElement("div");
        line.className = "term-line";
        line.innerHTML = html;
        outputEl.appendChild(line);
        outputEl.scrollTop = outputEl.scrollHeight;
    };

    const executeCommand = async (cmdString) => {
        const trimmed = cmdString.trim();
        if (!trimmed) return;

        appendLine(`nexus@os:${currentDir}$ ${cmdString}`, "term-cmd-log");
        history.push(cmdString);
        historyIdx = history.length;

        const matches = trimmed.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
        const args = matches.map(arg => arg.replace(/^"|"$/g, ""));
        const command = args[0].toLowerCase();
        const cmdArgs = args.slice(1);

        try {
            switch (command) {
                case "help":
                    appendHTML(`
                        <div class="term-help">
                            <div><strong>help</strong> &mdash; Show this help message</div>
                            <div><strong>clear</strong> &mdash; Clear terminal screen</div>
                            <div><strong>pwd</strong> &mdash; Print working directory</div>
                            <div><strong>ls [path]</strong> &mdash; List files and directories</div>
                            <div><strong>cd &lt;path&gt;</strong> &mdash; Change directory</div>
                            <div><strong>mkdir &lt;dirname&gt;</strong> &mdash; Create directory</div>
                            <div><strong>touch &lt;filename&gt;</strong> &mdash; Create file</div>
                            <div><strong>cat &lt;filename&gt;</strong> &mdash; Display file content</div>
                            <div><strong>rm &lt;path&gt;</strong> &mdash; Delete file or directory</div>
                            <div><strong>rename &lt;old&gt; &lt;new&gt;</strong> &mdash; Rename file/folder</div>
                            <div><strong>cp &lt;src&gt; &lt;dest&gt;</strong> &mdash; Copy file/folder</div>
                            <div><strong>mv &lt;src&gt; &lt;dest&gt;</strong> &mdash; Move file/folder</div>
                            <div><strong>echo &lt;text&gt; [&gt; file]</strong> &mdash; Print or redirect to file</div>
                            <div><strong>date</strong> &mdash; Show date/time</div>
                            <div><strong>whoami</strong> &mdash; Active user</div>
                            <div><strong>tree [path]</strong> &mdash; Show directory tree</div>
                        </div>
                    `);
                    break;
                case "clear": outputEl.innerHTML = ""; break;
                case "pwd": appendLine(currentDir); break;
                case "ls": {
                    const targetDir = cmdArgs[0] ? VFS.normalizePath(cmdArgs[0].startsWith("/") ? cmdArgs[0] : `${currentDir}/${cmdArgs[0]}`) : currentDir;
                    const items = await VFS.readDirectory(targetDir);
                    if (items.length === 0) appendLine("(empty directory)");
                    else {
                        const formatted = items.map(i => i.type === "folder" ? `<span class="term-dir">${i.name}/</span>` : `<span class="term-file">${i.name}</span>`).join("   ");
                        appendHTML(`<div>${formatted}</div>`);
                    }
                    break;
                }
                case "cd": {
                    if (!cmdArgs[0] || cmdArgs[0] === "~") currentDir = "/NEXUS";
                    else {
                        const targetPath = VFS.normalizePath(cmdArgs[0].startsWith("/") ? cmdArgs[0] : `${currentDir}/${cmdArgs[0]}`);
                        const node = await VFS.getNode(targetPath);
                        if (!node) appendLine(`cd: no such file or directory: ${cmdArgs[0]}`, "term-err");
                        else if (node.type !== "folder") appendLine(`cd: not a directory: ${cmdArgs[0]}`, "term-err");
                        else currentDir = targetPath;
                    }
                    updatePrompt();
                    break;
                }
                case "mkdir": {
                    if (!cmdArgs[0]) appendLine("mkdir: missing operand", "term-err");
                    else {
                        await VFS.createDirectory(cmdArgs[0].startsWith("/") ? cmdArgs[0] : `${currentDir}/${cmdArgs[0]}`);
                        appendLine(`Directory created: ${cmdArgs[0]}`, "term-success");
                    }
                    break;
                }
                case "touch": {
                    if (!cmdArgs[0]) appendLine("touch: missing file operand", "term-err");
                    else {
                        await VFS.createFile(cmdArgs[0].startsWith("/") ? cmdArgs[0] : `${currentDir}/${cmdArgs[0]}`, "");
                        appendLine(`File created: ${cmdArgs[0]}`, "term-success");
                    }
                    break;
                }
                case "cat": {
                    if (!cmdArgs[0]) appendLine("cat: missing file operand", "term-err");
                    else {
                        const content = await VFS.readFile(cmdArgs[0].startsWith("/") ? cmdArgs[0] : `${currentDir}/${cmdArgs[0]}`);
                        appendLine(content);
                    }
                    break;
                }
                case "rm": {
                    if (!cmdArgs[0]) appendLine("rm: missing operand", "term-err");
                    else {
                        await VFS.deleteNode(cmdArgs[0].startsWith("/") ? cmdArgs[0] : `${currentDir}/${cmdArgs[0]}`);
                        appendLine(`Removed: ${cmdArgs[0]}`, "term-success");
                    }
                    break;
                }
                case "rename": {
                    if (cmdArgs.length < 2) appendLine("rename: missing arguments", "term-err");
                    else {
                        await VFS.renameNode(cmdArgs[0].startsWith("/") ? cmdArgs[0] : `${currentDir}/${cmdArgs[0]}`, cmdArgs[1]);
                        appendLine(`Renamed to ${cmdArgs[1]}`, "term-success");
                    }
                    break;
                }
                case "cp": {
                    if (cmdArgs.length < 2) appendLine("cp: missing arguments", "term-err");
                    else {
                        await VFS.copyNode(cmdArgs[0].startsWith("/") ? cmdArgs[0] : `${currentDir}/${cmdArgs[0]}`, cmdArgs[1].startsWith("/") ? cmdArgs[1] : `${currentDir}/${cmdArgs[1]}`);
                        appendLine(`Copied successfully`, "term-success");
                    }
                    break;
                }
                case "mv": {
                    if (cmdArgs.length < 2) appendLine("mv: missing arguments", "term-err");
                    else {
                        await VFS.moveNode(cmdArgs[0].startsWith("/") ? cmdArgs[0] : `${currentDir}/${cmdArgs[0]}`, cmdArgs[1].startsWith("/") ? cmdArgs[1] : `${currentDir}/${cmdArgs[1]}`);
                        appendLine(`Moved successfully`, "term-success");
                    }
                    break;
                }
                case "echo": {
                    const raw = cmdArgs.join(" ");
                    const redirectIdx = raw.indexOf(">");
                    if (redirectIdx !== -1) {
                        const text = raw.substring(0, redirectIdx).trim().replace(/^"|"$/g, "");
                        const filename = raw.substring(redirectIdx + 1).trim();
                        await VFS.writeFile(filename.startsWith("/") ? filename : `${currentDir}/${filename}`, text);
                        appendLine(`Wrote to ${filename}`, "term-success");
                    } else appendLine(raw.replace(/^"|"$/g, ""));
                    break;
                }
                case "date": appendLine(new Date().toString()); break;
                case "whoami": appendLine("root@nexus-os"); break;
                case "tree": {
                    const startDir = cmdArgs[0] ? VFS.normalizePath(cmdArgs[0].startsWith("/") ? cmdArgs[0] : `${currentDir}/${cmdArgs[0]}`) : currentDir;
                    await renderTree(startDir, 0);
                    break;
                }
                default: appendLine(`Command not found: ${command}`, "term-err"); break;
            }
        } catch (err) {
            appendLine(`Error: ${err.message}`, "term-err");
        }
    };

    const renderTree = async (dirPath, depth) => {
        const indent = "&nbsp;&nbsp;".repeat(depth);
        appendHTML(`<div>${indent}├── <span class="term-dir">${VFS.getBasename(dirPath)}/</span></div>`);
        const items = await VFS.readDirectory(dirPath);
        for (const item of items) {
            if (item.type === "folder") await renderTree(item.path, depth + 1);
            else appendHTML(`<div>${"&nbsp;&nbsp;".repeat(depth + 1)}└── <span class="term-file">${item.name}</span></div>`);
        }
    };

    app.addDisposableListener(inputEl, "keydown", async (e) => {
        if (e.key === "Enter") {
            const val = inputEl.value;
            inputEl.value = "";
            await executeCommand(val);
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (history.length > 0 && historyIdx > 0) { historyIdx--; inputEl.value = history[historyIdx]; }
        } else if (e.key === "ArrowDown") {
            e.preventDefault();
            if (historyIdx < history.length - 1) { historyIdx++; inputEl.value = history[historyIdx]; }
            else { historyIdx = history.length; inputEl.value = ""; }
        } else if (e.key === "Tab") {
            e.preventDefault();
            const val = inputEl.value;
            const parts = val.split(" ");
            const lastPart = parts[parts.length - 1];
            if (parts.length === 1) {
                const cmds = ["help", "clear", "pwd", "ls", "cd", "mkdir", "touch", "cat", "rm", "rename", "cp", "mv", "echo", "date", "whoami", "tree"];
                const matched = cmds.filter(c => c.startsWith(val.toLowerCase()));
                if (matched.length === 1) inputEl.value = matched[0] + " ";
            }
        }
    });

    win.onClose = () => app.destroy();
}
