/**
 * NEXUS OS — Calculator Application
 * Features a safe mathematical expression parser (Shunting-Yard algorithm; NO dangerous eval),
 * calculation history log, keyboard bindings, and NexusApp lifecycle registration.
 */

import { NexusApp } from "../app-lifecycle.js";
import { WM } from "../window-manager.js";

// Safe Shunting-Yard Evaluator
function evaluateExpression(expr) {
    const tokens = [];
    let numberBuffer = "";

    for (let i = 0; i < expr.length; i++) {
        const char = expr[i];
        if (/\d|\./.test(char)) {
            numberBuffer += char;
        } else {
            if (numberBuffer) {
                tokens.push({ type: "NUMBER", value: parseFloat(numberBuffer) });
                numberBuffer = "";
            }
            if ("+-*/%()".includes(char)) {
                tokens.push({ type: "OPERATOR", value: char });
            }
        }
    }
    if (numberBuffer) {
        tokens.push({ type: "NUMBER", value: parseFloat(numberBuffer) });
    }

    const outputQueue = [];
    const operatorStack = [];
    const precedence = { "+": 1, "-": 1, "*": 2, "/": 2, "%": 2 };

    for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        if (token.type === "NUMBER") {
            outputQueue.push(token.value);
        } else if (token.type === "OPERATOR") {
            const op = token.value;
            if (op === "(") {
                operatorStack.push(op);
            } else if (op === ")") {
                while (operatorStack.length && operatorStack[operatorStack.length - 1] !== "(") {
                    outputQueue.push(operatorStack.pop());
                }
                operatorStack.pop();
            } else {
                if (op === "-" && (i === 0 || tokens[i - 1].value === "(" || tokens[i - 1].type === "OPERATOR")) {
                    outputQueue.push(0);
                }
                while (
                    operatorStack.length &&
                    operatorStack[operatorStack.length - 1] !== "(" &&
                    precedence[operatorStack[operatorStack.length - 1]] >= precedence[op]
                ) {
                    outputQueue.push(operatorStack.pop());
                }
                operatorStack.push(op);
            }
        }
    }

    while (operatorStack.length) {
        outputQueue.push(operatorStack.pop());
    }

    const stack = [];
    for (const token of outputQueue) {
        if (typeof token === "number") {
            stack.push(token);
        } else {
            const b = stack.pop();
            const a = stack.pop();
            if (a === undefined || b === undefined) throw new Error("Invalid expression");

            switch (token) {
                case "+": stack.push(a + b); break;
                case "-": stack.push(a - b); break;
                case "*": stack.push(a * b); break;
                case "/":
                    if (b === 0) throw new Error("Division by zero");
                    stack.push(a / b);
                    break;
                case "%": stack.push(a % b); break;
            }
        }
    }

    if (stack.length !== 1 || isNaN(stack[0])) throw new Error("Invalid expression");
    return stack[0];
}

export function launchCalculator() {
    const existing = Array.from(WM.windows.values()).find(w => w.appId === "calculator");
    if (existing) {
        WM.focusWindow(existing.id);
        return;
    }

    const app = new NexusApp("calculator", "Calculator");

    const win = WM.createWindow({
        appId: "calculator",
        title: "NEXUS Calculator",
        width: 360,
        height: 520,
        appInstance: app
    });

    app.windowInstance = win;

    let displayExpr = "";
    let history = [];

    win.bodyElement.innerHTML = `
        <div class="calc-app">
            <div class="calc-display-wrap">
                <div class="calc-history-preview" id="calc-hist-preview-${win.id}"></div>
                <div class="calc-main-display" id="calc-display-${win.id}">0</div>
            </div>

            <div class="calc-keypad">
                <button class="calc-btn btn-func" data-val="C">C</button>
                <button class="calc-btn btn-func" data-val="()">()</button>
                <button class="calc-btn btn-func" data-val="%">%</button>
                <button class="calc-btn btn-op" data-val="/">/</button>

                <button class="calc-btn" data-val="7">7</button>
                <button class="calc-btn" data-val="8">8</button>
                <button class="calc-btn" data-val="9">9</button>
                <button class="calc-btn btn-op" data-val="*">&times;</button>

                <button class="calc-btn" data-val="4">4</button>
                <button class="calc-btn" data-val="5">5</button>
                <button class="calc-btn" data-val="6">6</button>
                <button class="calc-btn btn-op" data-val="-">&minus;</button>

                <button class="calc-btn" data-val="1">1</button>
                <button class="calc-btn" data-val="2">2</button>
                <button class="calc-btn" data-val="3">3</button>
                <button class="calc-btn btn-op" data-val="+">+</button>

                <button class="calc-btn" data-val="0">0</button>
                <button class="calc-btn" data-val=".">.</button>
                <button class="calc-btn btn-func" data-val="back">&larr;</button>
                <button class="calc-btn btn-equals" data-val="=">=</button>
            </div>
        </div>
    `;

    const displayEl = win.bodyElement.querySelector(`#calc-display-${win.id}`);
    const histEl = win.bodyElement.querySelector(`#calc-hist-preview-${win.id}`);

    const updateDisplay = () => { displayEl.textContent = displayExpr || "0"; };

    const handleInput = (val) => {
        if (val === "C") {
            displayExpr = ""; histEl.textContent = "";
        } else if (val === "back") {
            displayExpr = displayExpr.slice(0, -1);
        } else if (val === "()") {
            const openCount = (displayExpr.match(/\(/g) || []).length;
            const closeCount = (displayExpr.match(/\)/g) || []).length;
            if (openCount > closeCount && displayExpr.slice(-1) !== "(") displayExpr += ")";
            else displayExpr += "(";
        } else if (val === "=") {
            if (!displayExpr) return;
            try {
                const res = evaluateExpression(displayExpr);
                histEl.textContent = `${displayExpr} =`;
                displayExpr = String(parseFloat(res.toFixed(8)));
                history.push(histEl.textContent + " " + displayExpr);
            } catch {
                displayEl.textContent = "Error";
                setTimeout(updateDisplay, 1200);
                return;
            }
        } else { displayExpr += val; }
        updateDisplay();
    };

    win.bodyElement.querySelectorAll(".calc-btn").forEach(btn => {
        btn.onclick = () => handleInput(btn.getAttribute("data-val"));
    });

    app.addDisposableListener(document, "keydown", (e) => {
        if (WM.activeWindowId !== win.id) return;
        const key = e.key;

        if (/\d|\.|\+|\-|\*|\/|\%|\(|\)/.test(key)) handleInput(key);
        else if (key === "Enter") handleInput("=");
        else if (key === "Backspace") handleInput("back");
        else if (key === "Escape") handleInput("C");
    });

    win.onClose = () => app.destroy();
}
