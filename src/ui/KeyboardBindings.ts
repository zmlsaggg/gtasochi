export type ControlAction =
  | "forward" | "backward" | "left" | "right" | "handbrake"
  | "inventory" | "doors" | "interact" | "sprint" | "pickup" | "enterExit" | "camera" | "map" | "phone" | "radio";

const STORAGE_KEY = "gts-controls-v1";
const ACTIONS: Array<{ id: ControlAction; label: string; defaultCode: string }> = [
  { id: "forward", label: "ВПЕРЁД / ГАЗ", defaultCode: "KeyW" },
  { id: "backward", label: "НАЗАД / ТОРМОЗ", defaultCode: "KeyS" },
  { id: "left", label: "ПОВОРОТ ВЛЕВО", defaultCode: "KeyA" },
  { id: "right", label: "ПОВОРОТ ВПРАВО", defaultCode: "KeyD" },
  { id: "handbrake", label: "РУЧНОЙ ТОРМОЗ", defaultCode: "Space" },
  { id: "sprint", label: "БЕГ ПЕШКОМ", defaultCode: "ShiftLeft" },
  { id: "doors", label: "ДВЕРИ АВТОМОБИЛЯ", defaultCode: "KeyH" },
  { id: "enterExit", label: "СЕСТЬ / ВЫЙТИ ИЗ ТРАНСПОРТА", defaultCode: "KeyE" },
  { id: "interact", label: "РАЗГОВОР / ЗАДАНИЕ", defaultCode: "KeyJ" },
  { id: "pickup", label: "ПОДОБРАТЬ КОШЕЛЁК", defaultCode: "KeyF" },
  { id: "camera", label: "СМЕНИТЬ КАМЕРУ", defaultCode: "KeyC" },
  { id: "map", label: "КАРТА ГОРОДА", defaultCode: "KeyM" },
  { id: "phone", label: "ТЕЛЕФОН", defaultCode: "KeyP" },
  { id: "inventory", label: "РЮКЗАК / ПРЕДМЕТЫ", defaultCode: "KeyI" },
  { id: "radio", label: "РАДИО", defaultCode: "KeyR" }
];

const GAME_CODES: Record<ControlAction, string> = {
  forward: "KeyW", backward: "KeyS", left: "KeyA", right: "KeyD",
  handbrake: "Space", sprint: "ShiftLeft", enterExit: "KeyE", pickup: "KeyF",
  inventory:"KeyI",doors:"KeyH",interact:"KeyJ", camera: "KeyC", map: "KeyM", phone: "KeyP", radio: "KeyR"
};
const RESERVED = new Set(["Escape", "Tab", "F5", "F11", "MetaLeft", "MetaRight"]);
type Bindings = Record<ControlAction, string>;
type PendingCapture = { action: ControlAction; onBound: (code: string) => void; onCancel: () => void };
let bindings: Bindings | null = null;
let pendingCapture: PendingCapture | null = null;
let installed = false;

function defaults(): Bindings {
  return Object.fromEntries(ACTIONS.map(action => [action.id, action.defaultCode])) as Bindings;
}

function currentBindings(): Bindings {
  if (bindings) return bindings;
  const value = defaults();
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Partial<Bindings>;
    const used = new Set<string>();
    for (const action of ACTIONS) {
      const code = stored[action.id];
      if (typeof code === "string" && code && !RESERVED.has(code) && !used.has(code)) {
        value[action.id] = code;
        used.add(code);
      } else {
        value[action.id] = action.defaultCode;
        used.add(action.defaultCode);
      }
    }
  } catch { /* Defaults are still usable when storage is disabled. */ }
  bindings = value;
  return value;
}

export function getActionBinding(action: ControlAction): string {
  return currentBindings()[action];
}

export function getActionKeyLabel(action: ControlAction): string {
  return formatKey(currentBindings()[action]);
}

export function formatKey(code: string): string {
  if (code === "Space") return "ПРОБЕЛ";
  if (code === "ShiftLeft") return "ЛЕВЫЙ SHIFT";
  if (code === "ShiftRight") return "ПРАВЫЙ SHIFT";
  if (code === "ControlLeft" || code === "ControlRight") return "CTRL";
  if (code === "AltLeft" || code === "AltRight") return "ALT";
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return "NUM " + code.slice(6);
  const arrows: Record<string, string> = {
    ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
    Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]",
    Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", Backslash: "\\"
  };
  return arrows[code] ?? code.toUpperCase();
}

export function setActionBinding(action: ControlAction, code: string): boolean {
  if (!code || RESERVED.has(code)) return false;
  const next = { ...currentBindings() };
  const oldCode = next[action];
  const occupied = ACTIONS.find(item => item.id !== action && next[item.id] === code);
  if (occupied) next[occupied.id] = oldCode;
  next[action] = code;
  bindings = next;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* In-memory rebinding still works. */ }
  window.dispatchEvent(new CustomEvent("gts-controls-changed"));
  return true;
}

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
}

function handleKeyboardEvent(event: KeyboardEvent): void {
  if (pendingCapture && event.type === "keydown") {
    const capture = pendingCapture;
    if (event.code === "Escape") {
      pendingCapture = null;
      event.preventDefault();
      event.stopImmediatePropagation();
      capture.onCancel();
      return;
    }
    if (RESERVED.has(event.code)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      capture.onCancel();
      pendingCapture = null;
      return;
    }
    pendingCapture = null;
    event.preventDefault();
    event.stopImmediatePropagation();
    capture.onBound(event.code);
    return;
  }
  if (pendingCapture) {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  if (isTextEntry(event.target)) return;
  const match = ACTIONS.find(action => currentBindings()[action.id] === event.code);
  if (!match) return;
  try {
    Object.defineProperty(event, "code", { configurable: true, value: GAME_CODES[match.id] });
  } catch {
    // KeyboardEvent objects are extensible in supported browsers; fail harmlessly otherwise.
  }
}

export function installKeyboardBindings(): void {
  if (installed) return;
  installed = true;
  window.addEventListener("keydown", handleKeyboardEvent, true);
  window.addEventListener("keyup", handleKeyboardEvent, true);
}

export function renderKeyBindings(container: HTMLElement): void {
  container.replaceChildren();
  for (const action of ACTIONS) {
    const row = document.createElement("div");
    row.className = "gts-keybind-row";
    const label = document.createElement("span");
    label.textContent = action.label;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "gts-keybind-button";
    button.textContent = formatKey(getActionBinding(action.id));
    button.setAttribute("aria-label", action.label + ": " + button.textContent + ". Нажмите, чтобы изменить.");
    button.addEventListener("click", () => {
      button.classList.add("listening");
      button.textContent = "НАЖМИТЕ КЛАВИШУ";
      pendingCapture = {
        action: action.id,
        onBound: code => { setActionBinding(action.id, code); renderKeyBindings(container); },
        onCancel: () => renderKeyBindings(container)
      };
    });
    row.append(label, button);
    container.append(row);
  }
}
